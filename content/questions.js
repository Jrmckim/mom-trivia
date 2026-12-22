// The game's content. Edit this file, push, and the game changes.
// "prompt" is how the family sees it on the TV; "prepPrompt" is how it's worded to Santhi.
// Question shapes are described at the top of js/questions.js.
// Changing a question's id or its options/items after Santhi has answered it means she must answer it again.

const photo = (name) => `content/photos/${name}.jpg`;

export const show = {
  title: 'Santhi Trivia',
  tagline: 'How well do you really know Santhi?',
  closing: 'Merry Christmas, Santhi. We love you.',
};

// One real photo, one AI fake. `answer` is the position of the real one in `options`.
const realOrFake = (id, round, options, answer) => ({
  id,
  type: 'mc',
  time: 20,
  prompt: `Real or AI? Pick the real photo. Round ${round} of 3`,
  options: options.map((name) => ({ image: photo(name) })),
  answer,
});

// Santhi ranks the people playing, live, on her phone. Meanwhile each player guesses their own spot
// in her order. When she is done the TV shows her order, with a sticker beside each spot for
// everyone who guessed it. "prepPrompt" and "prepHint" are how it is worded on her phone.
const whereAmI = (id, prompt, prepPrompt, prepHint, top = 'First pick', bottom = 'Last pick') => ({ id, type: 'rank', items: 'players', prompt, prepPrompt, prepHint, top, bottom });

export const questions = [
  realOrFake('photo-1', 1, ['w9b', 'k4t'], 1),
  {
    id: 'movie',
    type: 'mc',
    prep: 'write',
    prompt: "What is Santhi's favourite movie of all time?",
    prepPrompt: "What's your favourite movie of all time?",
    prepHint: 'Then add three fakes the family might fall for.',
  },
  {
    id: 'dog-pet',
    type: 'mc',
    prep: 'pick',
    time: 30,
    prompt: 'Which one does Santhi adopt?',
    prepPrompt: 'Which one do you adopt?',
    prepHint: 'You can only take one home.',
    // Ozzy, Fudge, Harper and Simon the cat, all from the SPCA. Shown in this order, so Simon is last.
    keepOrder: true,
    options: ['pet1', 'pet2', 'pet3', 'pet4'].map((name) => ({ image: photo(name) })),
  },
  {
    id: 'shabu',
    type: 'short',
    image: photo('shabu'),
    prompt: 'What is Shabu thinking, either right now or in the photo?',
  },
  whereAmI(
    'race',
    'Santhi is going on The Amazing Race and needs a partner. Where are you on her list?',
    'You are going on The Amazing Race and you need a partner. Who do you pick?',
    'Rank everyone from your first pick to your last. They are each guessing where you will put them, so be ready to defend it.'
  ),
  realOrFake('photo-2', 2, ['h2r', 'm7c'], 0),
  {
    id: 'unread',
    type: 'number',
    unit: 'messages',
    prompt: "How many unread messages are sitting on Santhi's phone right now (including Chelluri Groupchat)?",
    prepPrompt: 'How many unread messages are on your phone right now (including Chelluri Groupchat)?',
    prepHint: 'Go and check. Texts, WhatsApp, email, all of it.',
  },
  {
    id: 'wordle',
    type: 'mc',
    prep: 'write',
    prompt: "Which is Santhi's starting word in Wordle?",
    prepPrompt: "What's your starting word in Wordle?",
    prepHint: 'Then add three fakes the family might fall for.',
  },
  {
    id: 'arrested',
    type: 'short',
    prompt: 'Breaking news: Santhi has been arrested. What for?',
  },
  {
    id: 'two-truths',
    type: 'mc',
    prep: 'lie',
    time: 30,
    prompt: "Two truths and a lie. Which one is Santhi's lie?",
    prepPrompt: 'What are two true things about you that we might not know, and one lie?',
    prepHint: 'The family has to spot the lie, so surprising truths and a believable lie work best.',
  },
  whereAmI(
    'friend',
    'Santhi is on a game show, answering a question for $1 million on an unknown subject. She can phone a friend. Where are you on her list?',
    'You are on a game show, answering a question for $1 million on an unknown subject. You can phone a friend. Who do you call?',
    'Rank everyone from the first person you would call to the last. They are each guessing where you will put them.',
    'First call',
    'Last call'
  ),
  {
    id: 'free-trip',
    type: 'mc',
    prep: 'write',
    prompt: 'Santhi wins a free trip and has to leave tomorrow. Where does she go?',
    prepPrompt: 'You win a free trip and have to leave tomorrow. Where do you go?',
    prepHint: 'Then add three fakes the family might fall for.',
  },
  realOrFake('photo-3', 3, ['q3n', 'd5x'], 1),
  {
    id: 'first-law',
    type: 'short',
    prompt: 'Santhi is put in charge of the country. What is her first law?',
  },
  // Any questions Santhi writes herself are played here, just before the last one.
  // The last round is a surprise for Santhi. The TV and her phone show `prompt`, an ordinary-looking
  // question. Everyone else's phone tells them it is fake and asks `secretPrompt` instead. The
  // reveal shows what they all wrote, with names, and nobody scores.
  {
    id: 'surprise',
    type: 'short',
    secret: true,
    time: 90,
    max: 140,
    prompt: 'Santhi gets her own reality TV show. What is it called?',
    secretPrompt: 'Write down your favourite thing about Santhi.',
  },
];
