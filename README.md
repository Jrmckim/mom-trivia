# Santhi Trivia

A family trivia game about Mom. She answers the questions first, on her phone.
Then everyone plays on their phones while the questions show on the TV.

No build step. It is plain HTML, CSS and JavaScript, served by GitHub Pages.

## Who opens what

| Who | Link |
| --- | --- |
| Players | the site address |
| The TV | the site address with `?host=<host key>` |
| Mom | the site address with `?mom=<mom key>` |
| The gift card | `card.html?mom=<mom key>` |

Add `g=test` to any link to use the rehearsal game instead of the real one.
The keys are not in this repo.

## Changing the questions

Edit [content/questions.js](content/questions.js). Each question has a type:

- `mc` multiple choice. `prep: 'write'` lets Mom type her answer and three fakes.
  `prep: 'pick'` gives her your options to pick from. `answer: 2` fixes the answer
  and skips Mom. Options can have an `image` for photo questions; the photos live in `content/photos/`.
- `rank` put things in Mom's order. Points for how close you get.
  With `items: 'players'` Mom ranks the people playing, live, on her phone, while each player guesses their
  own spot in her order. The TV waits until she is done, then shows her order with a sticker beside each
  spot for everyone who guessed it. Spot on is 1000 points, one off is 500, two off is 250.
  Anyone who joins after one of these rounds has started sits that round out.
- `number` closest guess wins.
- `short` everyone writes an answer, the answers pop up on the TV one at a time, all the same size, then Mom picks
  her favourite on her phone. Only then does the TV show who wrote each one. Add `image` to show a photo with the prompt.
  With `secret: true` it is a surprise for Mom: the TV and her phone show `prompt`, a decoy, while every
  player's phone opens with a stop screen and then asks `secretPrompt`. The reveal shows what they all
  wrote, with names, and nobody scores.

An `mc` question with `prep: 'lie'` is two truths and a lie: Mom types all three and the family spots the lie.

Mom can also add up to five questions of her own from her phone, on the screen where she checks her answers.
They are saved with her answers, not in this file, and are played just before the last question.

If you change a question's `id` or its options after Mom has answered it,
she has to answer that one again.

## Running the game

Nobody has to touch the TV. Open the TV link on it and leave it. Mom runs the game from her phone:
she starts it, and after each answer she taps "Next question" when the room is ready. The TV page
does the work, so it has to stay open.

The scores are hidden all game. Each answer screen shows who got it right, and the scores go up
once, at the end, from last place to first.

Options, top right on the TV, is the backup: it can move the game on if Mom's phone is not at hand
(so can Space or Enter), and it has full screen and the two resets, one that keeps Mom's answers and
one that clears everything. Click a player's name in the lobby to remove them.

## Trying it on your own computer

```bash
python3 -m http.server 4173
```

Open `http://localhost:4173/?backend=local&host=host` for the TV,
`?backend=local&mom=mom` for Mom and `?backend=local` for a player
(add `&seat=2` for a second player in the same browser). Nothing leaves
your browser in this mode.

To see every screen at once, open `http://localhost:4173/sample.html`. It shows the TV, Mom's phone
and two players' phones side by side in a made-up game, with invented answers that play themselves.
The invented answers are at the top of `js/sample.js`.

## The database

Live answers are kept in four `mt_` tables in a Supabase project.
[supabase/schema.sql](supabase/schema.sql) creates them and
[supabase/remove.sql](supabase/remove.sql) removes them when the party is over.
The key in [js/config.js](js/config.js) is a publishable key. The database
rules decide what it can do: phones can read the game state and player list,
and everything else needs the host key or Mom's key.
