# Shelf Stack: special books (ideas to pick up next time)

Status: the **overdue book** and the **book drop** are built, with the rules for all specials (see "Already in the game"). The rest are ideas.

## Already in the game

- **Overdue book.** About 1 bundle in 9 brings one (never more than one out at a time). It has a red tag in its top corner that counts down the bundles left to clear its shelf, starting at 6, and flashes for the last 2.
  - **Cleared in time:** "Returned on time!" and a bonus of 300 × level.
  - **Runs out:** the book turns **heavy** (grey, two dark straps), and its shelf takes two clears. The first clear empties the rest of the shelf and frees the book; the next clear removes it.
  - **How to play:** it's in the "6 · Special Books" chapter.
  - **Code** (`shelfstack.js`):
    - `OVERDUE_*` and `HEAVY` constants;
    - `spawnNext` (marks a book with `OVERDUE_FLAG`);
    - `lockPiece` (countdown, turning heavy, the on-time bonus);
    - `finishClear` (heavy shelves stay);
    - `drawBoardBook` and `drawDueTag`.
- **Rules for every special** (built with the overdue book; new specials should follow them):
  - **Seen coming:** a bundle's special is decided when it comes up on the cart's NEXT spot, and the cart shows its tag (`nextSpecial`, `drawMini`'s `special`).
  - **No holding:** a bundle with a special can't go on hold. Trying gives a dull blip and "Special books can't be held" (`holdPiece`, `hasSpecial`). The bundle on hold never has one.
  - **How to play:** one chapter, "6 · Special Books": a line on what specials are, then a part for each (so far "Overdue book").
- **Book drop.** Built as described in "Book drop: decided" below.
  - **Numbers:** about 1 bundle in 30 (`DROP_CHANCE` 0.033), a 5-drop gold tag (`DROP_DROPS`), and points of 25 × level for the first book returned, 50 for the second, and so on (`DROP_STEP`).
  - **Same drop:** if its count reaches 0 on the same drop that clears its shelf, it's cancelled. If other shelves clear on that drop, they go first, then it goes off.
  - **Falling:** in each column, everything above its lowest returned book drops down to close the gaps. Older holes lower down stay.
  - **Code:** `SPECIAL`, `specialKind`, `bookLook`, `linkedBooks`, `startClear` (cancelling), `startReturn`, `finishReturn`, `drawSlot`, `drawBookMarks`; the chain outline is in `drawBoard`.
- **Marks over the shelves.** Special books' tags and icons are drawn after the planks, so a shelf never covers them (`drawBoard`).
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
| **Book drop (return slot)** (built) | a slot icon | (doesn't wait for a clear: when its count ends, every book of its colour connected to it is returned and the books above fall; clearing its shelf first cancels it; see "Book drop: decided") | **Yes, gold** | goes off |
| **Bookend** | solid end block | never clears by itself; holds books in place | n/a | probably skip: too frustrating |

Why only some specials have counters:

- The specials with a counter are either **"grab it while you can" rewards** (rare edition, encyclopedia) or the single **"deal with it or suffer" book** (overdue).
- The **bookmark** is simple and good whenever you get it.
- **Shh** is a comeback tool, so it should be reliable.
- The **library card** is too small a reward to time.
- Avoid two different punishments ticking at once: it gets stressful fast, especially for younger players.

### Book drop: decided
The skill is in placing it, not in earning it.

- **How it arrives:** by chance on a bundle, uncommon (about 1 in 30 bundles). It isn't earned. Like every special it's shown on the cart and can't be held, and only one countdown book is out at a time, overdue included.
- **Its book:** one book in the bundle wears the badge (a slot icon) and a **gold** countdown tag, starting at 5 drops.
- **Building the chain:** until the count reaches 0, the player can keep dropping bundles of the same colour so they touch it, or touch books already linked to it.
  - **Touching** means sides only: up, down, left or right, not corners.
  - The linked books get a faint gold outline, so the player can see the chain grow.
- **When the count reaches 0:** it returns every book of its colour that's connected to the badged book at that moment, its own bundle's included, so 4 books at least.
  - Then the books above each gap fall straight down. Shelves that fill up this way clear too, as a chain reaction.
- **Cancelled:** if the badged book's shelf clears before the count reaches 0, the book drop is cancelled. The shelf clears as normal and nothing else happens. So the player has to keep its shelf from clearing while building the chain.
- **Points:** grow with the chain: each book returned is worth more than the one before.
- **Heavy books** are grey, so they're never part of a chain. They stay put and can block one.
- **The exception:** it's the one special that doesn't act when its shelf clears. It acts when its countdown ends, and clearing its shelf cancels it.

The numbers it was built with are under "Already in the game". They're easy to tune after playtesting.

## Suggested first step

1. Turn the overdue tag into the **shared counter tag**, red or gold (`drawDueTag` takes a colour, and the cell stores which kind it is).
2. Add the **Rare edition**: a gold counter, 6 drops, and a big bonus if its shelf clears in a multi-shelf clear.
3. Add the **Bookmark**: no counter; clearing its shelf clears the shelf below too.

That gives one of each kind next to the overdue book: a timed reward and a plain reward. You can then feel the balance before adding more.

## Open questions

- **Bonus sizes** for the Rare edition and the Encyclopedia set. Should they scale with level, as the overdue bonus does?
- **Mockups first?** Mock these up on the design canvas ("Shelf Stack Logo") before building: each book's look on a shelf and in a falling bundle.
