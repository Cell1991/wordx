import pytest
from httpx import AsyncClient
from httpx._transports.asgi import ASGITransport
from sqlalchemy import select
from main import app
from app.database.models import Base, Game, GamePlayer, GameRoom, Move
from app.database.session import AsyncSessionLocal, engine, init_db


@pytest.mark.asyncio
async def test_match_history_endpoints_and_filtering():
    await init_db()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Clear existing history
        await client.delete("/api/history")

        # 1. Create a solo room (1 human player, no bot)
        solo_res = await client.post("/api/rooms", json={
            "host_name": "SoloPlayer",
            "game_mode": "HP",
        })
        assert solo_res.status_code == 200
        solo_pin = solo_res.json()["game_pin"]

        # 2. Create a bot room (1 human player + 1 bot)
        bot_room_res = await client.post("/api/rooms", json={
            "host_name": "HumanHero",
            "game_mode": "HP",
        })
        assert bot_room_res.status_code == 200
        bot_pin = bot_room_res.json()["game_pin"]

        # Join bot into room
        join_bot_res = await client.post(f"/api/rooms/{bot_pin}/join", json={
            "game_pin": bot_pin,
            "player_name": "SparkBot",
            "is_bot": True,
            "bot_difficulty": "easy",
        })
        assert join_bot_res.status_code == 200

        # Give player in bot room some points
        bot_game_id = bot_room_res.json()["game_id"]
        async with AsyncSessionLocal() as session:
            player = (await session.execute(
                select(GamePlayer).where(GamePlayer.game_id == bot_game_id, GamePlayer.is_bot.is_(False))
            )).scalars().first()
            if player:
                player.score = 25
                await session.commit()

        # 2.5 Create a debug room with bot (is_debug=True)
        debug_room_res = await client.post("/api/rooms", json={
            "host_name": "DebugTester",
            "game_mode": "HP",
            "is_debug": True,
        })
        assert debug_room_res.status_code == 200
        debug_pin = debug_room_res.json()["game_pin"]
        debug_game_id = debug_room_res.json()["game_id"]

        # Join bot into debug room
        await client.post(f"/api/rooms/{debug_pin}/join", json={
            "game_pin": debug_pin,
            "player_name": "DebugBot",
            "is_bot": True,
            "bot_difficulty": "easy",
        })

        # 2.7 Create a 0-score match with bot (both scores = 0)
        zero_score_res = await client.post("/api/rooms", json={
            "host_name": "ZeroHero",
            "game_mode": "HP",
        })
        zero_pin = zero_score_res.json()["game_pin"]
        await client.post(f"/api/rooms/{zero_pin}/join", json={
            "game_pin": zero_pin,
            "player_name": "ZeroBot",
            "is_bot": True,
            "bot_difficulty": "easy",
        })

        # 3. Fetch match history list (default limit=50)
        hist_res = await client.get("/api/history")
        assert hist_res.status_code == 200
        data = hist_res.json()
        assert data["success"] is True
        history = data["history"]

        # Assert only scored bot match is present; solo match, debug match, and 0-score match are excluded
        pins_in_history = [h["game_pin"] for h in history]
        assert bot_pin in pins_in_history
        assert zero_pin not in pins_in_history
        assert solo_pin not in pins_in_history
        assert debug_pin not in pins_in_history

        # 4. Test 404 for non-existent or debug match replay
        res_404 = await client.get("/api/history/non-existent-game-id")
        assert res_404.status_code == 404
        res_debug_404 = await client.get(f"/api/history/{debug_game_id}")
        assert res_debug_404.status_code == 404

        # 5. Test clear history endpoint
        res_clear = await client.delete("/api/history")
        assert res_clear.status_code == 200
        assert res_clear.json()["success"] is True


@pytest.mark.asyncio
async def test_replay_merges_reactive_card_into_other_players_turn():
    """A legacy standalone CARD_USED move (e.g. SHIELD cast by PlayerA) sharing a turn_number
    with a real PLACE move by PlayerB must be merged into PlayerB's move, not left as its own
    separate move/turn in the replay."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as db_session:
        room = GameRoom(
            id="game-reactive-card", game_pin="999666", host_player_id="pA",
            game_mode="HP", starting_hp=100, max_players=2, status="FINISHED",
        )
        game = Game(
            id="game-reactive-card", status="FINISHED", current_player_id="pB",
            turn_number=2, starting_hp=100, tile_bag=[], board_state={},
        )
        pA = GamePlayer(
            id="pA", game_id=game.id, display_name="PlayerA",
            hp=100, max_hp=100, turn_order=0, connection_status="ONLINE", session_token="tok_a",
        )
        pB = GamePlayer(
            id="pB", game_id=game.id, display_name="PlayerB",
            hp=100, max_hp=100, turn_order=1, connection_status="ONLINE", session_token="tok_b",
        )
        shield_move = Move(
            id="move-shield", game_id=game.id, player_id="pA", turn_number=1,
            move_type="CARD_USED", placed_tiles=[], words_formed=[], score_earned=0,
            card_details={"card": "SHIELD", "description": "Activated Shield protection"},
        )
        place_move = Move(
            id="move-place", game_id=game.id, player_id="pB", turn_number=1,
            move_type="PLACE", placed_tiles=[{"row": 9, "col": 13, "letter": "A", "value": 1}],
            words_formed=[{"word": "CAT"}], score_earned=5,
        )
        db_session.add_all([room, game, pA, pB, shield_move, place_move])
        await db_session.commit()

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/history/game-reactive-card")
        assert res.status_code == 200
        moves = res.json()["moves"]

        # Only PlayerB's turn move should be present -- the shield must NOT be a standalone move.
        assert len(moves) == 1
        merged = moves[0]
        assert merged["player_id"] == "pB"
        assert merged["words_formed"][0]["word"] == "CAT"

        cards = merged["card_details"]
        assert cards and len(cards) == 1
        assert cards[0]["card"] == "SHIELD"
        # The merged card event must still be attributed to the player who actually cast it.
        assert cards[0]["player_id"] == "pA"
        assert cards[0]["player_name"] == "PlayerA"


@pytest.mark.asyncio
async def test_admin_key_protection_for_history_deletion():
    from app.core.config import settings
    # Temporarily set ADMIN_SECRET_KEY
    settings.ADMIN_SECRET_KEY = "test-super-secret-key"
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            # Unauthorized attempt without header should fail with 403
            res_no_key = await client.delete("/api/history")
            assert res_no_key.status_code == 403

            # Unauthorized attempt with wrong header should fail with 403
            res_wrong_key = await client.delete("/api/history", headers={"X-Admin-Key": "wrong-key"})
            assert res_wrong_key.status_code == 403

            # Authorized attempt with correct header should succeed
            res_correct_key = await client.delete("/api/history", headers={"X-Admin-Key": "test-super-secret-key"})
            assert res_correct_key.status_code == 200
            assert res_correct_key.json()["success"] is True
    finally:
        settings.ADMIN_SECRET_KEY = None


@pytest.mark.asyncio
async def test_post_game_ai_analysis_in_replay():
    """Verify Post-Game AI Analysis evaluates recorded turns, detects suboptimal moves vs best moves,
    provides Thai/English coaching tips, and computes player accuracy & key moments."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with AsyncSessionLocal() as db_session:
        room = GameRoom(
            id="game-ai-analysis-test", game_pin="777888", host_player_id="p1",
            game_mode="CLASSIC", starting_hp=100, max_players=2, status="FINISHED",
        )
        game = Game(
            id="game-ai-analysis-test", status="FINISHED", current_player_id="p1",
            turn_number=3, starting_hp=100, tile_bag=[], board_state={},
        )
        p1 = GamePlayer(
            id="p1", game_id=game.id, display_name="Alice",
            hp=100, max_hp=100, score=16, turn_order=0, connection_status="ONLINE", session_token="tok_p1",
        )
        p2 = GamePlayer(
            id="p2", game_id=game.id, display_name="Bob",
            hp=100, max_hp=100, score=12, turn_order=1, connection_status="ONLINE", session_token="tok_p2",
        )
        # Turn 1: Alice has rack Q,U,I,E,T,A,T (can make QUIET for higher score, but plays AT for 2 pts)
        t1_rack = [
            {"id": "1", "letter": "Q", "value": 10},
            {"id": "2", "letter": "U", "value": 1},
            {"id": "3", "letter": "I", "value": 1},
            {"id": "4", "letter": "E", "value": 1},
            {"id": "5", "letter": "T", "value": 1},
            {"id": "6", "letter": "A", "value": 1},
            {"id": "7", "letter": "S", "value": 1},
        ]
        m1 = Move(
            id="move-ai-1", game_id=game.id, player_id="p1", turn_number=1,
            move_type="PLACE",
            placed_tiles=[
                {"row": 7, "col": 7, "letter": "A", "value": 1},
                {"row": 7, "col": 8, "letter": "T", "value": 1},
            ],
            words_formed=[{"word": "AT", "score": 2}],
            score_earned=2,
            rack_before=t1_rack,
        )
        # Turn 2: Bob passes while holding playable tiles C,A,T,D,O,G,S
        t2_rack = [
            {"id": "8", "letter": "C", "value": 3},
            {"id": "9", "letter": "A", "value": 1},
            {"id": "10", "letter": "T", "value": 1},
            {"id": "11", "letter": "D", "value": 2},
            {"id": "12", "letter": "O", "value": 1},
            {"id": "13", "letter": "G", "value": 2},
            {"id": "14", "letter": "S", "value": 1},
        ]
        m2 = Move(
            id="move-ai-2", game_id=game.id, player_id="p2", turn_number=2,
            move_type="PASS",
            placed_tiles=[],
            words_formed=[],
            score_earned=0,
            rack_before=t2_rack,
        )
        db_session.add_all([room, game, p1, p2, m1, m2])
        await db_session.commit()

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/history/game-ai-analysis-test")
        assert res.status_code == 200
        payload = res.json()
        assert payload["success"] is True

        # Top-level analysis summary
        assert "analysis" in payload
        summary = payload["analysis"]
        player_ids = [p["player_id"] for p in summary["players"]]
        assert "p1" in player_ids
        assert "p2" in player_ids
        assert len(summary["key_moments"]) >= 1

        moves = payload["moves"]
        assert len(moves) == 2

        # Turn 1 analysis: Alice played AT (2 pts), solver finds a much stronger word (e.g. QUIETS/QUIET)
        a1 = moves[0]["analysis"]
        assert a1 is not None
        assert a1["actual_score"] == 2
        assert a1["best_score"] > 2
        assert a1["missed_points"] == a1["best_score"] - 2
        assert a1["classification"] in ("INACCURACY", "MISTAKE", "BLUNDER")
        assert "เทิร์นที่ 1" in a1["coach_tip_th"]
        assert "Turn 1" in a1["coach_tip_en"]
        assert len(a1["best_tiles"]) >= 2

        # Turn 2 analysis: Bob passed when playable words existed on the board
        a2 = moves[1]["analysis"]
        assert a2 is not None
        assert a2["actual_score"] == 0
        assert a2["best_score"] > 0
        assert a2["missed_points"] > 0
        assert "ข้ามเทิร์น" in a2["coach_tip_th"]


