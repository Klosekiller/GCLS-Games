# Shelf Stack: special books (ideas to pick up next time)

Status: **ideas only**. Nothing here is built yet, apart from the overdue book (see "Already in the game").

## Already in the game

- **Overdue book.** About 1 bundle in 9 brings one (never more than one out at a time). It has a red tag in its top corner that counts down the bundles left to clear its shelf, starting at 6, and flashes for the last 2.
  - **Cleared in time:** "Returned on time!" and a bonus of 300 × level.
  - **Runs out:** the book turns **heavy** (grey, two dark straps), and its shelf takes two clears. The first clear empties the rest of the shelf and frees the book; the next clear removes it.
  - **How to play:** has a chapter for it, "6 · Overdue Books".
  - **Code** (`shelfstack.js`):
    - `OVERDUE_*` and `HEAVY` constants;
    - `spawnNext` (marks a book with `OVERDUE_FLAG`);
    - `lockPiece` (countdown, turning heavy, the on-time bonus);
    - `finishClear` (heavy shelves stay);
    - `drawBoardBook` and `drawDueTag`.
- **Danger sway.** When books reach the top 6 shelves, the bookcase rocks gently, more the higher the stack. It's off for reduced motion (`dangerLevel`, in `drawBoard`).

## Ground rules for special books

- **Rare and readable.** At most one special on screen at a time. Each has one clear look (a tag, a glow or an icon on the spine), never only a new colour, since colour already means the bundle's shape.
- **Mostly rewards.** The heavy book is the one "bad" special. New ones should mostly be treats.
- **They act when their shelf clears.** It's the same rule as the overdue book: one thing to learn.
- **Specials on the falling bundle:** show the icon and a slightly stronger glow.
- **Specials on the shelf:** keep the icon so the player can plan around it.
- **When a special's shelf clears:** it gets its own pop-up and sound, as "Returned on time!" does.

## Countdowns (move limits)

Some specials get a counter: so many moves to clear them to keep a bonus or avoid a punishment.

- **A "move" is one bundle dropped**, the same as the overdue tag. Rotating and sliding don't count, so careful play isn't punished.
- **One shared tag** in the top corner with the number. Its colour says what's at stake:
  - **gold:** a bonus you'll lose;
  - **red:** a punishment you'll get.
- **One countdown book at a time**, overdue included. A new one only appears once the last one is cleared or has run out.
- **The tag flashes** for the last 2 drops, as it does now.
- **Optional:** the starting count could depend on the level, for example 8 drops early on and 5 later.

## The ideas

| Special | Looks like | When its shelf clears | Counter? | If the counter runs out |
|---|---|---|---|---|
| **Overdue book** (built) | red tag | +300 × level | **Yes, red** | turns heavy: its shelf takes two clears |
| **Rare edition** | sparkling, gilt edges | big bonus if cleared together with at least one other shelf | **Yes, gold** | the sparkle fades; it becomes an ordinary book |
| **Encyclopedia set** | gold bands | that clear pays double | **Yes, gold** | loses its double points |
| **Bookmark** | a ribbon hanging out | also clears the shelf below | No | (none) |
| **Shh (quiet sign)** | "Shh" sign on the spine | slows the fall for the next few bundles | No | (none) |
| **Library card** | a card sticking out | a free extra hold on the next bundle | No | (none) |
| **Book drop (return slot)** | a slot icon | every book of its colour on the board pops off, and the books above settle | No | (none) |
| **Bookend** | solid end block | never clears by itself; holds books in place | n/a | probably skip: too frustrating |

Why only some specials have counters:

- The specials with a counter are either **"grab it while you can" rewards** (rare edition, encyclopedia) or the single **"deal with it or suffer" book** (overdue).
- The **bookmark** is simple and good whenever you get it.
- **Shh** is a comeback tool, so it should be reliable.
- The **library card** is too small a reward to time.
- Avoid two different punishments ticking at once: it gets stressful fast, especially for younger players.

The **book drop** is powerful (it can clear a lot of the board), so leave it until the others feel balanced.

## Suggested first step

1. Turn the overdue tag into the **shared counter tag**, red or gold (`drawDueTag` takes a colour, and the cell stores which kind it is).
2. Add the **Rare edition**: a gold counter, 6 drops, and a big bonus if its shelf clears in a multi-shelf clear.
3. Add the **Bookmark**: no counter; clearing its shelf clears the shelf below too.

That gives one of each kind next to the overdue book: a timed reward and a plain reward. You can then feel the balance before adding more.

## Open questions

- **Bonus sizes** for the Rare edition and the Encyclopedia set. Should they scale with level, as the overdue bonus does?
- **Holding.** Should holding a bundle keep its special book? Holding an overdue bundle drops its tag at the moment, which lets a player dodge it.
- **Next / On hold preview.** Should the cart show a special before it falls?
- **How to play.** Should specials get one combined "Special books" chapter (a picture and a line each), or should Overdue Books grow into it?
- **Mockups first?** Mock these up on the design canvas ("Shelf Stack Logo") before building: each book's look on a shelf and in a falling bundle.
