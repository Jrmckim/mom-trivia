// The game's content. Edit this file, push, and the game changes.
// "prompt" is how the family sees it on the TV; "prepPrompt" is how it's worded to Mom.
// Question shapes are described at the top of js/questions.js.
// Changing a question's id or its options/items after Mom has answered it means she must answer it again.

const photo = (label, color) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${color}"/><text x="200" y="165" font-family="sans-serif" font-size="40" font-weight="700" fill="#fff" text-anchor="middle">${label}</text></svg>`
  );

export const show = {
  title: 'Mom Trivia',
  tagline: 'How well do you really know Mom?',
  closing: 'Merry Christmas, Mom. We love you.',
};

export const questions = [
  {
    id: 'movie',
    type: 'mc',
    prep: 'write',
    prompt: "What is Mom's favourite movie of all time?",
    prepPrompt: "What's your favourite movie of all time?",
    prepHint: 'Then add three fakes the family might fall for.',
  },
  {
    id: 'catchphrase',
    type: 'mc',
    prep: 'pick',
    prompt: 'Which of these does Mom say the most?',
    prepPrompt: 'Be honest. Which of these do you say the most?',
    options: ['Did you eat?', 'Wear a jacket.', 'When I was your age…', 'Call me when you get there.'],
  },
  {
    id: 'did-you-eat',
    type: 'number',
    unit: 'times',
    prompt: 'On a normal visit, how many times a day does Mom ask if you have eaten?',
    prepPrompt: 'On a normal visit, how many times a day do you ask us if we have eaten?',
  },
  {
    id: 'favourites',
    type: 'rank',
    prompt: "Rank the family from Mom's favourite to least favourite.",
    prepPrompt: 'Rank the family from your favourite to your least favourite. No ties. We can take it.',
    items: ['Kid one', 'Kid two', 'Kid three', 'Dad'],
    top: 'Favourite',
    bottom: 'Least favourite',
  },
  {
    id: 'three-days',
    type: 'short',
    prompt: "Write the text Mom sends when you haven't called in three days.",
  },
  {
    id: 'photo',
    type: 'mc',
    answer: 2,
    time: 30,
    prompt: 'Three of these photos of Mom are AI fakes. Which one is real?',
    options: [
      { image: photo('Photo 1', '#0E6E6B') },
      { image: photo('Photo 2', '#B8741A') },
      { image: photo('Photo 3', '#2F2A85') },
      { image: photo('Photo 4', '#7A1F5C') },
    ],
  },
  {
    id: 'unread',
    type: 'number',
    unit: 'messages',
    prompt: "How many unread messages are sitting on Mom's phone right now?",
    prepPrompt: 'Go and check. How many unread messages are on your phone right now?',
    prepHint: 'Texts, WhatsApp, email, all of it.',
  },
  {
    id: 'superpower',
    type: 'mc',
    prep: 'pick',
    prompt: "Which one is Mom's real superpower?",
    prepPrompt: 'Which one of these is your real superpower?',
    options: [
      'Finding a lost thing in four seconds',
      'Hearing a lie over the phone',
      'Making dinner appear for surprise guests',
      'Guilt, delivered in complete silence',
    ],
  },
  {
    id: 'chores',
    type: 'rank',
    prompt: 'Rank these chores from the one Mom minds least to the one she cannot stand.',
    prepPrompt: 'Rank these chores from the one you mind least to the one you cannot stand.',
    items: ['Laundry', 'Dishes', 'Vacuuming', 'Cooking dinner', 'Grocery shopping'],
    top: 'Minds least',
    bottom: 'Cannot stand',
  },
  {
    id: 'its-fine',
    type: 'short',
    prompt: 'What is Mom actually thinking when she says "It\'s fine"?',
  },
  {
    id: 'free-trip',
    type: 'mc',
    prep: 'write',
    prompt: 'Mom wins a free trip and has to leave tomorrow. Where does she go?',
    prepPrompt: 'You win a free trip and have to leave tomorrow. Where do you go?',
    prepHint: 'Then add three fakes the family might fall for.',
  },
  {
    id: 'first-phone',
    type: 'number',
    format: 'year',
    prompt: 'What year did Mom get her first cell phone?',
    prepPrompt: 'What year did you get your first cell phone?',
    prepHint: 'Your best guess is fine.',
  },
  {
    id: 'when-i-was',
    type: 'short',
    prompt: 'Finish Mom\'s sentence: "When I was your age…"',
  },
  {
    id: 'restaurant',
    type: 'short',
    prompt: "Mom's cooking is getting its own restaurant. Name it.",
  },
];
