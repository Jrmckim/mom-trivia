# Mom Trivia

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
  and skips Mom. Options can have an `img` for photo questions.
- `rank` put things in Mom's order. Points for how close you get.
- `number` closest guess wins.
- `short` everyone writes an answer, Mom picks her favourite on her phone.

If you change a question's `id` or its options after Mom has answered it,
she has to answer that one again.

## Running the game

On the TV, Space or Enter moves things along. Options, top right, has full
screen and the two resets: one keeps Mom's answers, one clears everything.
Click a player's name in the lobby to remove them.

## Trying it on your own computer

```bash
python3 -m http.server 4173
```

Open `http://localhost:4173/?backend=local&host=host` for the TV,
`?backend=local&mom=mom` for Mom and `?backend=local` for a player
(add `&seat=2` for a second player in the same browser). Nothing leaves
your browser in this mode.

## The database

Live answers are kept in four `mt_` tables in a Supabase project.
[supabase/schema.sql](supabase/schema.sql) creates them and
[supabase/remove.sql](supabase/remove.sql) removes them when the party is over.
The key in [js/config.js](js/config.js) is a publishable key. The database
rules decide what it can do: phones can read the game state and player list,
and everything else needs the host key or Mom's key.
