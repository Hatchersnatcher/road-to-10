# The loop between Road to 10 and Claude

The app sends its history out as one text file. Claude reads it and sends back one block of notes. Both steps are the player's own taps. Nothing goes by itself.

## Out: Send to Claude

`road-to-10-YYYY-MM-DD.txt`, plain text. It holds:

1. A short ask, and this format in brief.
2. How to read a shot.
3. After the word `DATA`, one JSON object:

| Field | What it is |
|---|---|
| `lastRound`, `notSentBefore` | The newest round, and the rounds Claude hasn't been sent yet |
| `claudeNotes` | The notes the app is using now |
| `profile` | Clubs with stated distances, goals and settings, with no photo |
| `season`, `lastRoundNumbers` | Totals the app has worked out, against a 10 handicap |
| `learned` | Each club's learned distance, how many shots it rests on, and which way it misses |
| `rounds` | Every round. A round logged in the app has holes and shots. An older one has only its total |
| `swings` | Swing reads as text, with no video or pictures |

A shot is `[club, lie, yards to the green before it, yards it went, yards right of its aim, finish, side, details]`.
Minus means left. Lie: t tee, f fairway, r rough, s sand, x trees. Finish: F fairway, R rough, S sand, T trees, G green, W water, X lost. No distance means the shot was logged without a spot on the map.

The AI key is never in this file.

## Back: notes for the app

One block, copied and pasted into the app, or opened as a text file:

```
ROAD-TO-10 NOTES
{
  "v": 1,
  "date": "2027-01-04",
  "summary": "Two or three sentences the caddie should keep in mind.",
  "focus": "One line for the next round",
  "aims": {"i7": -5},
  "prefer": [{"club": "i6", "lie": "tee", "why": "In play most often"}],
  "avoid": [{"club": "w3", "lie": "fairway", "why": "Mostly topped"}],
  "safeTee": ["i6", "i5"],
  "holes": {"winston-lake": {"9": {"club": "i5", "note": "Left side is safe."}}},
  "thoughts": {"iron": "Finish high"},
  "range": [{"title": "Driver", "do": ["20 cuts at a 30 yard fairway"]}],
  "layup": 100
}
END OF NOTES
```

- Everything but the JSON braces is optional. A field left out is cleared, because new notes replace the old ones.
- `aims` is yards, minus is left, 15 at most. `layup` is 40 to 150 yards.
- Club ids: `dr` driver, `drx` driver cut, `drh` driver high, `drc` driver choked down, `w3 w5 w7`, `h2` to `h6`, `i2` to `i9`, `pw`, `gw` 50, `sw` 56, `lw` 60. `thoughts` also takes `iron`, `wedge`, `wood`, `hybrid`, `chip`, `sand`, `putt`.
- Course ids are the `id` values in `js/courses.js`.

## What the app does with a block

1. It checks the block. A cut-off or changed block is refused, and anything the app doesn't know is listed and left out.
2. It shows each change as old and new, before anything is saved.
3. The player taps to use it. Undo puts the last notes back, up to eight times.

Notes never touch logged shots or scores.

## Other files the app opens

- `{"app":"road-to-10","kind":"backup","docs":{…}}`: a full backup from the Me tab, or the private start file.
- `{"app":"road-to-10","kind":"past-rounds","rounds":[{"date","course","tees","rating","slope","score","differential","holes"}]}`: older rounds. Rounds already there aren't doubled.
- `{"app":"road-to-10","kind":"course","name","city","lat","lon","par","hcp","tees","holes"}`: another course.
