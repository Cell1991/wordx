"""
Post-Game AI Match Analysis Engine (Chess.com-style Game Review for Crossword Battle Arena).

Reconstructs the board state turn-by-turn, evaluates the optimal dictionary placement
available from each player's rack snapshot, classifies move quality (Brilliant, Best,
Great, Good, Inaccuracy, Mistake, Blunder), and generates bilingual (TH/EN) coaching feedback.
"""

from typing import Any
from app.game.board import Board
from app.game.hint import find_hint_suggestions


class AnalysisCache:
    """In-memory cache for completed match analysis results."""

    def __init__(self, max_size: int = 150):
        self._cache: dict[str, dict[str, Any]] = {}
        self._max_size = max_size

    def get(self, key: str) -> dict[str, Any] | None:
        return self._cache.get(key)

    def set(self, key: str, value: dict[str, Any]) -> None:
        if len(self._cache) >= self._max_size:
            oldest = list(self._cache.keys())[: (self._max_size // 4)]
            for k in oldest:
                self._cache.pop(k, None)
        self._cache[key] = value


analysis_cache = AnalysisCache()


def _normalize_card_list(card_details: Any) -> list[dict[str, Any]]:
    if not card_details:
        return []
    if isinstance(card_details, dict):
        return [card_details]
    if isinstance(card_details, list):
        return [c for c in card_details if isinstance(c, dict)]
    return []


def _infer_direction(placed_tiles: list[dict[str, Any]]) -> str:
    if len(placed_tiles) <= 1:
        return "across"
    rows = {t.get("row", 0) for t in placed_tiles}
    return "across" if len(rows) == 1 else "down"


def _inspect_bonuses(tiles: list[dict[str, Any]]) -> tuple[list[str], str, str]:
    """
    Inspects which bonus cells a list of placed tiles covers and returns:
    (bonus_tags, thai_phrase, english_phrase)
    """
    tags: list[str] = []
    has_tl = False
    has_dl = False
    has_power = False

    for t in tiles:
        r = int(t.get("row", 0))
        c = int(t.get("col", 0))
        mult = Board.multiplier_at(r, c)
        if mult == 3:
            has_tl = True
        elif mult == 2:
            has_dl = True
        if Board.is_power_cell(r, c):
            has_power = True

    if len(tiles) >= 7:
        tags.append("BINGO")
    if has_tl:
        tags.append("TRIPLE_LETTER")
    if has_dl:
        tags.append("DOUBLE_LETTER")
    if has_power:
        tags.append("SECRET_POWER")

    direction = _infer_direction(tiles)
    dir_th = "ในแนวขวาง" if direction == "across" else "ในแนวตั้ง"
    dir_en = "horizontally" if direction == "across" else "vertically"

    if "BINGO" in tags and "TRIPLE_LETTER" in tags:
        return (
            tags,
            "ลงบนช่อง Triple Letter พร้อมโบนัส Bingo 7 ตัวอักษร",
            "onto a Triple Letter square with a 7-tile Bingo bonus",
        )
    if "BINGO" in tags:
        return (
            tags,
            "แบบวางครบ 7 ตัวอักษร (Bingo +50 แต้ม)",
            "for a 7-tile Bingo (+50 bonus)",
        )
    if "TRIPLE_LETTER" in tags:
        return (
            tags,
            "ลงบนช่อง Triple Letter (คูณ 3)",
            "onto a Triple Letter (3L) bonus cell",
        )
    if "DOUBLE_LETTER" in tags:
        return (
            tags,
            "ลงบนช่อง Double Letter (คูณ 2)",
            "onto a Double Letter (2L) bonus cell",
        )
    if "SECRET_POWER" in tags:
        return (
            tags,
            "ทับช่อง Secret Power",
            "covering a Secret Power cell",
        )
    return tags, dir_th, dir_en


def analyze_match_replay(
    game_id: str,
    players: list[dict[str, Any]],
    replay_moves: list[dict[str, Any]],
) -> dict[str, Any]:
    """
    Performs a full turn-by-turn Chess.com-style post-game AI review.
    Mutates each move in `replay_moves` to attach `move["analysis"]` and returns
    the match-level summary with per-player accuracy, rating breakdown, and top missed opportunities.
    """
    last_move_id = replay_moves[-1].get("move_id", "") if replay_moves else "empty"
    cache_key = f"analysis_{game_id}_{len(replay_moves)}_{last_move_id}"
    cached = analysis_cache.get(cache_key)
    if cached is not None:
        move_analyses = cached.get("move_analyses", [])
        for idx, m in enumerate(replay_moves):
            if idx < len(move_analyses):
                m["analysis"] = move_analyses[idx]
        return cached["summary"]

    current_board: dict[str, dict[str, Any]] = {}
    move_analyses: list[dict[str, Any]] = []

    player_stats: dict[str, dict[str, Any]] = {}
    for p in players:
        pid = p["id"]
        player_stats[pid] = {
            "player_id": pid,
            "display_name": p.get("display_name", "Player"),
            "is_bot": bool(p.get("is_bot", False)),
            "turns_analyzed": 0,
            "accuracy_sum": 0.0,
            "total_actual_score": 0,
            "total_optimal_score": 0,
            "total_missed_points": 0,
            "counts": {
                "BRILLIANT": 0,
                "BEST": 0,
                "GREAT": 0,
                "GOOD": 0,
                "INACCURACY": 0,
                "MISTAKE": 0,
                "BLUNDER": 0,
            },
            "missed_opportunities": [],
        }

    all_key_moments: list[dict[str, Any]] = []

    for idx, m in enumerate(replay_moves):
        step_number = idx + 1
        turn_number = int(m.get("turn_number") or step_number)
        pid = m.get("player_id", "")
        p_name = m.get("player_name", "Player")
        move_type = str(m.get("move_type") or "PLACE").upper()
        actual_score = int(m.get("score_earned") or 0)
        placed_tiles = m.get("placed_tiles") or []
        words_formed = m.get("words_formed") or []
        actual_words = [
            str(w.get("word", "")).upper()
            for w in words_formed
            if isinstance(w, dict) and w.get("word")
        ]
        actual_primary_word = actual_words[0] if actual_words else None

        # 1. Apply any DESTROY_TILE card used in this turn BEFORE evaluating/placing tiles
        for c_ev in _normalize_card_list(m.get("card_details")):
            if str(c_ev.get("card", "")).upper() == "DESTROY_TILE":
                r_del = c_ev.get("row")
                c_del = c_ev.get("col")
                if r_del is not None and c_del is not None:
                    current_board.pop(f"{r_del}_{c_del}", None)

        # 2. Standalone CARD_USED move (legacy format)
        if move_type == "CARD_USED":
            analysis_obj = {
                "step_number": step_number,
                "turn_number": turn_number,
                "classification": "TACTICAL",
                "symbol": "★",
                "label": "Tactical Card",
                "accuracy": 100.0,
                "actual_word": None,
                "actual_score": actual_score,
                "best_word": None,
                "best_score": actual_score,
                "best_direction": None,
                "best_tiles": [],
                "missed_points": 0,
                "bonuses_hit": [],
                "alternatives": [],
                "coach_tip_th": f"เทิร์นที่ {turn_number} ใช้การ์ดกลยุทธ์เพื่อชิงความได้เปรียบ",
                "coach_tip_en": f"Turn {turn_number}: Deployed a tactical card for strategic advantage.",
            }
            m["analysis"] = analysis_obj
            move_analyses.append(analysis_obj)
            continue

        # 3. Determine rack snapshot for AI solver
        rack_before = m.get("rack_before") or []
        if not rack_before and placed_tiles:
            rack_before = [
                {"letter": t.get("letter", ""), "value": t.get("value", 0)}
                for t in placed_tiles
            ]

        is_first_move = len(current_board) == 0
        suggestions = (
            find_hint_suggestions(
                board_cells=current_board,
                rack_tiles=rack_before,
                is_first_move=is_first_move,
                max_suggestions=3,
            )
            if rack_before
            else []
        )

        best_cand = suggestions[0] if suggestions else None
        solver_best_score = int(best_cand["score"]) if best_cand else 0

        # Never report a lower 'best_score' than what the player actually achieved
        if move_type == "PLACE" and actual_score >= solver_best_score and actual_score > 0:
            best_score = actual_score
            best_word = actual_primary_word or (best_cand["word"] if best_cand else None)
            best_direction = _infer_direction(placed_tiles)
            best_tiles = [
                {
                    "row": int(t.get("row", 0)),
                    "col": int(t.get("col", 0)),
                    "letter": str(t.get("letter", "")).upper(),
                    "value": int(t.get("value", 0)),
                }
                for t in placed_tiles
            ]
            missed_points = 0
        elif best_cand and solver_best_score > 0:
            best_score = solver_best_score
            best_word = str(best_cand["word"]).upper()
            best_direction = str(best_cand.get("direction", "across"))
            best_tiles = best_cand.get("tiles", [])
            missed_points = max(0, best_score - actual_score)
        else:
            best_score = actual_score
            best_word = actual_primary_word
            best_direction = _infer_direction(placed_tiles) if placed_tiles else None
            best_tiles = placed_tiles
            missed_points = 0

        bonuses_hit, bonus_th, bonus_en = _inspect_bonuses(best_tiles)

        # 4. Classify move quality & accuracy
        if best_score <= 0:
            accuracy = 100.0
            classification = "BEST"
            symbol = "✓"
            label = "Optimal Pass"
        else:
            ratio = actual_score / best_score
            accuracy = round(min(100.0, max(0.0, ratio * 100.0)), 1)

            if missed_points == 0:
                if (
                    actual_score >= 24
                    or len(placed_tiles) >= 7
                    or ("TRIPLE_LETTER" in bonuses_hit and actual_score >= 15)
                ):
                    classification = "BRILLIANT"
                    symbol = "!!"
                    label = "Brilliant"
                else:
                    classification = "BEST"
                    symbol = "★"
                    label = "Best Move"
            elif actual_score > 0 and (missed_points <= 3 or ratio >= 0.80):
                classification = "GREAT"
                symbol = "!"
                label = "Great Move"
            elif actual_score > 0 and (missed_points <= 7 or ratio >= 0.55):
                classification = "GOOD"
                symbol = "✓"
                label = "Good Move"
            elif missed_points <= 14:
                classification = "INACCURACY"
                symbol = "?!"
                label = "Inaccuracy"
            elif missed_points <= 24:
                classification = "MISTAKE"
                symbol = "?"
                label = "Mistake"
            else:
                classification = "BLUNDER"
                symbol = "??"
                label = "Blunder"

        # 5. Build Bilingual Coaching Tip (Thai & English)
        if best_score <= 0:
            action_th = "ข้ามเทิร์น (Pass)" if move_type == "PASS" else "เปลี่ยนตัวอักษร (Exchange)"
            coach_tip_th = (
                f"เทิร์นที่ {turn_number} ไม่มีช่องที่สามารถต่อคำศัพท์ได้จากตัวอักษรในมือ "
                f"การเลือก{action_th}จึงเป็นการตัดสินใจที่ถูกต้อง"
            )
            coach_tip_en = (
                f"Turn {turn_number}: No valid words were playable with your rack. "
                f"Choosing to {move_type.lower()} was the optimal play."
            )
        elif missed_points == 0:
            played_label = actual_primary_word or best_word or "คำศัพท์"
            if classification == "BRILLIANT":
                coach_tip_th = (
                    f"เทิร์นที่ {turn_number} ยอดเยี่ยมมาก! คุณต่อคำว่า {played_label} {bonus_th} "
                    f"กวาดแต้มสูงสุดของเทิร์นนี้ไปถึง {actual_score} แต้ม"
                )
                coach_tip_en = (
                    f"Turn {turn_number}: Brilliant find! Playing '{played_label}' {bonus_en} "
                    f"captured the maximum possible {actual_score} pts."
                )
            else:
                coach_tip_th = (
                    f"เทิร์นที่ {turn_number} เดินหมากได้แม่นยำที่สุด! คำว่า {played_label} "
                    f"ทำได้ {actual_score} แต้ม ซึ่งเป็นแต้มสูงสุดในจังหวะนี้"
                )
                coach_tip_en = (
                    f"Turn {turn_number}: Best move! Playing '{played_label}' earned the "
                    f"highest possible {actual_score} pts on this board."
                )
        elif move_type in ("PASS", "EXCHANGE"):
            action_th = "ข้ามเทิร์น" if move_type == "PASS" else "เปลี่ยนตัวอักษร"
            coach_tip_th = (
                f"เทิร์นที่ {turn_number} ถ้าคุณต่อคำว่า {best_word} {bonus_th} "
                f"จะได้ถึง {best_score} แต้ม แทนที่จะ{action_th} (0 แต้ม)"
            )
            coach_tip_en = (
                f"Turn {turn_number}: If you played '{best_word}' {bonus_en}, "
                f"you could have scored {best_score} pts instead of 0 pts ({move_type.lower()})."
            )
        else:
            played_str = f" (คุณเล่น {actual_primary_word})" if actual_primary_word and actual_primary_word != best_word else ""
            coach_tip_th = (
                f"เทิร์นที่ {turn_number} ถ้าคุณต่อคำว่า {best_word} {bonus_th} "
                f"จะได้ {best_score} แต้ม แทนที่จะเป็น {actual_score} แต้ม{played_str} (+{missed_points} แต้ม)"
            )
            coach_tip_en = (
                f"Turn {turn_number}: Playing '{best_word}' {bonus_en} would score "
                f"{best_score} pts instead of {actual_score} pts (+{missed_points} pts)."
            )

        alternatives = [
            {
                "word": str(s["word"]).upper(),
                "score": int(s["score"]),
                "direction": str(s.get("direction", "across")),
                "tiles": s.get("tiles", []),
            }
            for s in suggestions[:3]
        ]

        analysis_obj = {
            "step_number": step_number,
            "turn_number": turn_number,
            "classification": classification,
            "symbol": symbol,
            "label": label,
            "accuracy": accuracy,
            "actual_word": actual_primary_word,
            "actual_score": actual_score,
            "best_word": best_word,
            "best_score": best_score,
            "best_direction": best_direction,
            "best_tiles": best_tiles,
            "missed_points": missed_points,
            "bonuses_hit": bonuses_hit,
            "alternatives": alternatives,
            "coach_tip_th": coach_tip_th,
            "coach_tip_en": coach_tip_en,
        }

        m["analysis"] = analysis_obj
        move_analyses.append(analysis_obj)

        # 6. Accumulate per-player stats
        if pid in player_stats:
            ps = player_stats[pid]
            ps["turns_analyzed"] += 1
            ps["accuracy_sum"] += accuracy
            ps["total_actual_score"] += actual_score
            ps["total_optimal_score"] += best_score
            ps["total_missed_points"] += missed_points
            if classification in ps["counts"]:
                ps["counts"][classification] += 1

            if missed_points >= 5 and best_word:
                moment = {
                    "step_number": step_number,
                    "turn_number": turn_number,
                    "player_id": pid,
                    "player_name": p_name,
                    "classification": classification,
                    "symbol": symbol,
                    "label": label,
                    "actual_word": actual_primary_word,
                    "actual_score": actual_score,
                    "move_type": move_type,
                    "best_word": best_word,
                    "best_score": best_score,
                    "best_direction": best_direction,
                    "best_tiles": best_tiles,
                    "missed_points": missed_points,
                    "bonuses_hit": bonuses_hit,
                    "coach_tip_th": coach_tip_th,
                    "coach_tip_en": coach_tip_en,
                }
                ps["missed_opportunities"].append(moment)
                all_key_moments.append(moment)

        # 7. Commit this move's placed tiles onto `current_board` for the next turn
        for pt in placed_tiles:
            r_pt = int(pt.get("row", 0))
            c_pt = int(pt.get("col", 0))
            current_board[f"{r_pt}_{c_pt}"] = {
                "row": r_pt,
                "col": c_pt,
                "letter": str(pt.get("letter", "")).upper(),
                "value": int(pt.get("value", 0)),
                "player_id": pid,
                "turn_number": turn_number,
            }

    # Finalize per-player summaries
    players_summary: list[dict[str, Any]] = []
    for p in players:
        pid = p["id"]
        ps = player_stats[pid]
        turns = ps["turns_analyzed"]
        avg_acc = round(ps["accuracy_sum"] / turns, 1) if turns > 0 else 100.0
        ps["missed_opportunities"].sort(key=lambda item: item["missed_points"], reverse=True)
        players_summary.append({
            "player_id": pid,
            "display_name": ps["display_name"],
            "is_bot": ps["is_bot"],
            "turns_analyzed": turns,
            "accuracy": avg_acc,
            "total_actual_score": ps["total_actual_score"],
            "total_optimal_score": ps["total_optimal_score"],
            "total_missed_points": ps["total_missed_points"],
            "counts": ps["counts"],
            "top_missed": ps["missed_opportunities"][:3],
        })

    all_key_moments.sort(key=lambda item: item["missed_points"], reverse=True)

    summary = {
        "players": players_summary,
        "key_moments": all_key_moments[:5],
    }

    analysis_cache.set(cache_key, {
        "move_analyses": move_analyses,
        "summary": summary,
    })

    return summary
