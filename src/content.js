'use strict';

/* All game content lives here so it is easy to tweak before your party.
   Trivia: the FIRST option is always the correct one (options are shuffled in game). */

const TRIVIA = [
  { q: 'Where did the tradition of decorating Christmas trees begin?', options: ['Germany', 'England', 'Norway', 'The USA'], fact: 'Decorated evergreens were a German tradition by the 1500s, later made famous in Britain by Queen Victoria and Prince Albert.' },
  { q: "Which reindeer was NOT in the 1823 poem 'A Visit from St. Nicholas'?", options: ['Rudolph', 'Dasher', 'Prancer', 'Comet'], fact: "Rudolph didn't join the team until 1939, more than a century after the poem." },
  { q: "In 'The Twelve Days of Christmas', what arrives on the fifth day?", options: ['Five gold rings', 'Five calling birds', 'Five geese a-laying', 'Five French hens'], fact: "The song was first published in England in 1780, as part of a children's memory game." },
  { q: "What is the name of the Grinch's dog?", options: ['Max', 'Rex', 'Buddy', 'Spot'], fact: 'Poor Max is made to play a reindeer, with a single antler tied to his head.' },
  { q: 'Which country gives London the giant Christmas tree in Trafalgar Square every year?', options: ['Norway', 'Sweden', 'Canada', 'Finland'], fact: 'Oslo has sent a tree every year since 1947 as a thank-you for British support during World War II.' },
  { q: "In 'Home Alone', where are the McCallisters flying when they leave Kevin behind?", options: ['Paris', 'London', 'Rome', 'Miami'], fact: "In 'Home Alone 2' the family heads to Miami while Kevin lands in New York." },
  { q: 'The first artificial Christmas trees, made in 19th-century Germany, were made of what?', options: ['Dyed goose feathers', 'Painted paper', 'Tin foil', 'Horsehair'], fact: 'Feather trees were popular in Germany in the late 1800s and are now prized by collectors.' },
  { q: 'In which country is a bucket of KFC a hugely popular Christmas dinner?', options: ['Japan', 'South Korea', 'Brazil', 'Australia'], fact: "It started with a 1974 'Kentucky for Christmas' advert, and many families order weeks in advance." },
  { q: "'Noel' comes from the Latin word 'natalis'. What does it mean?", options: ['Birth', 'Snow', 'Light', 'Joy'], fact: "'Natalis' means 'birthday', the same root as the English word 'natal'." },
  { q: "In the movie 'Elf', Buddy travels from the North Pole to which city?", options: ['New York City', 'Chicago', 'Boston', 'Toronto'], fact: 'Buddy finds his dad working in the Empire State Building.' },
  { q: 'What colour are the berries of European mistletoe?', options: ['White', 'Red', 'Purple', 'Orange'], fact: 'Tradition says a berry was plucked for every kiss. When the berries ran out, so did the kissing!' },
  { q: 'In which modern-day country was the real Saint Nicholas born?', options: ['Turkey', 'Greece', 'Italy', 'The Netherlands'], fact: 'Nicholas was a 4th-century bishop of Myra, famous for secret gift-giving.' },
  { q: 'According to Guinness World Records, which is the best-selling single of all time?', options: ['White Christmas', 'All I Want for Christmas Is You', 'Last Christmas', 'Jingle Bell Rock'], fact: "Bing Crosby's 'White Christmas' has sold an estimated 50 million copies." },
  { q: 'How many points does a snowflake almost always have?', options: ['6', '4', '8', '12'], fact: 'Water molecules freeze into a hexagonal pattern, so snow crystals grow with six-fold symmetry.' },
  { q: "In 'A Christmas Carol', who was Scrooge's business partner?", options: ['Jacob Marley', 'Bob Cratchit', 'Mr. Fezziwig', 'Fred'], fact: 'Charles Dickens wrote the whole story in about six weeks in 1843.' },
  { q: 'What is the log-shaped French Christmas cake called?', options: ['Bûche de Noël', 'Galette des Rois', 'Stollen', 'Panettone'], fact: 'It honours the old tradition of burning a Yule log in the hearth.' },
  { q: "Which of Santa's reindeer has a name meaning 'thunder'?", options: ['Donner', 'Blitzen', 'Comet', 'Dasher'], fact: "Donner means thunder and Blitzen means lightning. In the 1823 poem they were 'Dunder and Blixem'." },
  { q: 'The poinsettia, a classic Christmas plant, is native to which country?', options: ['Mexico', 'Brazil', 'Spain', 'India'], fact: "It's named after Joel Poinsett, the first US minister to Mexico, who brought it home in the 1820s." },
  { q: 'In Icelandic folklore, how many mischievous Yule Lads visit before Christmas?', options: ['13', '3', '7', '12'], fact: 'They have names like Spoon-Licker, Door-Slammer and Sausage-Swiper.' },
  { q: "Who composed the music for the ballet 'The Nutcracker'?", options: ['Tchaikovsky', 'Mozart', 'Beethoven', 'Vivaldi'], fact: "It premiered in St Petersburg in 1892, and it wasn't a hit at first!" },
  { q: 'In Italy, who flies around delivering presents on the night of 5 January?', options: ['La Befana', 'Krampus', 'Ded Moroz', 'Sinterklaas'], fact: 'La Befana is a kindly witch on a broomstick. Naughty children get a lump of coal.' },
  { q: 'What is traditionally hidden in a British Christmas pudding for good luck?', options: ['A silver coin', 'A bean', 'A walnut', 'A peppercorn'], fact: 'Whoever finds the sixpence is said to enjoy good luck in the year ahead.' },
  { q: "How many ghosts visit Scrooge in 'A Christmas Carol', counting Marley?", options: ['4', '3', '5', '2'], fact: 'First Marley, then the Ghosts of Christmas Past, Present and Yet to Come.' },
  { q: 'What is the classic flavour of a red-and-white candy cane?', options: ['Peppermint', 'Cinnamon', 'Strawberry', 'Aniseed'], fact: 'The red stripes only appeared around 1900. Earlier candy canes were plain white.' },
  { q: 'Which country gave the world the Advent calendar?', options: ['Germany', 'Denmark', 'Austria', 'Switzerland'], fact: 'The first printed Advent calendars appeared in Germany in the early 1900s.' },
  { q: 'Rudolph was created in 1939 for which department store?', options: ['Montgomery Ward', "Macy's", 'Sears', 'Harrods'], fact: 'The store gave away about 2.4 million copies of the Rudolph booklet that first year.' },
  { q: 'What were mince pies originally filled with?', options: ['Meat', 'Only fruit', 'Chocolate', 'Cheese'], fact: 'Medieval mince pies mixed minced meat with fruit and spices.' },
  { q: 'Which horned creature from Alpine folklore punishes naughty children?', options: ['Krampus', 'Jack Frost', 'Belsnickel', 'Old Man Winter'], fact: 'On Krampusnacht (5 December), people dress up as Krampus and parade through Alpine towns.' },
];

const EMOJI = [
  { emoji: '🏠👦😱✈️', cat: 'Movie', answer: 'Home Alone', accept: ['home alone'] },
  { emoji: '🧝‍♂️🗽🎄', cat: 'Movie', answer: 'Elf', accept: ['elf'] },
  { emoji: '🐻‍❄️🚂', cat: 'Movie', answer: 'The Polar Express', accept: ['polar express'] },
  { emoji: '💚😠🎄🎁', cat: 'Movie', answer: 'The Grinch', accept: ['grinch', 'how the grinch stole christmas', 'the grinch who stole christmas'] },
  { emoji: '😱🌙🎃🎄', cat: 'Movie', answer: 'The Nightmare Before Christmas', accept: ['nightmare before christmas'] },
  { emoji: '🎅📜', cat: 'Movie', answer: 'The Santa Clause', accept: ['santa clause'] },
  { emoji: '🔔🔔🏃‍♂️🛣️', cat: 'Movie', answer: 'Jingle All the Way', accept: ['jingle all the way'] },
  { emoji: '✨3️⃣4️⃣🛣️', cat: 'Movie', answer: 'Miracle on 34th Street', accept: ['miracle on 34th street', 'miracle on thirty fourth street', 'miracle on 34 street'] },
  { emoji: '❤️🤓☝️', cat: 'Movie', answer: 'Love Actually', accept: ['love actually'] },
  { emoji: '🏢🔫🎄💥', cat: 'Movie', answer: 'Die Hard', accept: ['die hard'] },
  { emoji: '👻📖🎄', cat: 'Book & movie', answer: 'A Christmas Carol', accept: ['christmas carol', 'scrooge'] },
  { emoji: '4️⃣🎄', cat: 'Movie', answer: 'Four Christmases', accept: ['four christmases', '4 christmases'] },
  { emoji: '🥜💥🩰', cat: 'Ballet', answer: 'The Nutcracker', accept: ['nutcracker'] },
  { emoji: '🔴👃🦌', cat: 'Song', answer: 'Rudolph the Red-Nosed Reindeer', accept: ['rudolph the red nosed reindeer', 'rudolph'] },
  { emoji: '🔔🔔🪨', cat: 'Song', answer: 'Jingle Bell Rock', accept: ['jingle bell rock'] },
  { emoji: '🤍🎄', cat: 'Song', answer: 'White Christmas', accept: ['white christmas'] },
  { emoji: '🤫🌃', cat: 'Carol', answer: 'Silent Night', accept: ['silent night'] },
  { emoji: '😂🌍', cat: 'Carol', answer: 'Joy to the World', accept: ['joy to the world'] },
  { emoji: '🅾️🎄', cat: 'Carol', answer: 'O Christmas Tree', accept: ['o christmas tree', 'oh christmas tree', 'o tannenbaum', 'oh tannenbaum'] },
  { emoji: '🪨🔄🎄', cat: 'Song', answer: "Rockin' Around the Christmas Tree", accept: ['rockin around the christmas tree', 'rocking around the christmas tree'] },
  { emoji: '1️⃣2️⃣📅🎄', cat: 'Carol', answer: 'The Twelve Days of Christmas', accept: ['twelve days of christmas', '12 days of christmas'] },
  { emoji: '🎅➡️🏙️', cat: 'Song', answer: 'Santa Claus Is Coming to Town', accept: ['santa claus is coming to town', 'santa claus is comin to town', 'santa is coming to town'] },
  { emoji: '🔚🎄', cat: 'Song', answer: 'Last Christmas', accept: ['last christmas'] },
  { emoji: '🙏🎄🫵', cat: 'Song', answer: 'All I Want for Christmas Is You', accept: ['all i want for christmas is you', 'all i want for christmas'] },
  { emoji: '👊🏛️', cat: 'Carol', answer: 'Deck the Halls', accept: ['deck the halls', 'deck the hall'] },
  { emoji: '🥈🔔', cat: 'Song', answer: 'Silver Bells', accept: ['silver bells'] },
  { emoji: '🤏🥁👦', cat: 'Song', answer: 'The Little Drummer Boy', accept: ['little drummer boy'] },
  { emoji: '❄️🤔🏞️', cat: 'Song', answer: 'Winter Wonderland', accept: ['winter wonderland'] },
  { emoji: '🎅👶', cat: 'Song', answer: 'Santa Baby', accept: ['santa baby'] },
  { emoji: '3️⃣🤴', cat: 'Carol', answer: 'We Three Kings', accept: ['we three kings', 'we three kings of orient are', 'three kings'] },
  { emoji: '🤫🎅', cat: 'Christmas thing', answer: 'Secret Santa', accept: ['secret santa'] },
  { emoji: '🎄🍘💥', cat: 'Christmas thing', answer: 'Christmas cracker', accept: ['christmas cracker', 'christmas crackers', 'cracker'] },
  { emoji: '❄️🌍', cat: 'Christmas thing', answer: 'Snow globe', accept: ['snow globe', 'snowglobe'] },
  { emoji: '🌿💋', cat: 'Christmas thing', answer: 'Mistletoe', accept: ['mistletoe', 'kiss under the mistletoe', 'kissing under the mistletoe'] },
  { emoji: '🧝📚', cat: 'Christmas thing', answer: 'Elf on the Shelf', accept: ['elf on the shelf', 'elf on a shelf'] },
  { emoji: '🪵🔥', cat: 'Christmas thing', answer: 'Yule log', accept: ['yule log'] },
  { emoji: '🤮🎄🧶', cat: 'Christmas thing', answer: 'Ugly Christmas sweater', accept: ['ugly christmas sweater', 'ugly christmas jumper', 'ugly sweater', 'ugly jumper', 'christmas jumper', 'christmas sweater'] },
  { emoji: '🔥🍫☕', cat: 'Christmas thing', answer: 'Hot chocolate', accept: ['hot chocolate', 'hot cocoa'] },
  { emoji: '❄️⚾🥊', cat: 'Christmas thing', answer: 'Snowball fight', accept: ['snowball fight', 'snowball fights'] },
];

/* Words with common anagrams (TINSEL/SILENT, CAROL/CORAL, ANGEL/ANGLE...) are left out on purpose. */
const WORDS = [
  'REINDEER', 'SNOWMAN', 'MISTLETOE', 'ORNAMENT', 'STOCKING', 'CANDYCANE', 'GINGERBREAD', 'CHIMNEY', 'SLEIGH',
  'WREATH', 'HOLLY', 'JINGLE', 'FROSTY', 'EGGNOG', 'ICICLE', 'SNOWFLAKE', 'MITTENS', 'CHESTNUT', 'NUTCRACKER',
  'POINSETTIA', 'ADVENT', 'NATIVITY', 'RIBBON', 'WRAPPING', 'COOKIES', 'FIREPLACE', 'BLIZZARD', 'SNOWBALL',
  'TOBOGGAN', 'LANTERN', 'PUDDING', 'TURKEY', 'CRACKER', 'BAUBLE', 'GARLAND', 'YULETIDE', 'SHEPHERD', 'FESTIVE',
  'CELEBRATE', 'JOLLY', 'MERRY', 'PEPPERMINT', 'CINNAMON', 'NUTMEG', 'MARSHMALLOW', 'COCOA', 'SCARF', 'RUDOLPH',
  'GRINCH', 'SCROOGE', 'NORTHPOLE', 'SNOWGLOBE', 'STARLIGHT', 'CHEER', 'PRANCER', 'VIXEN', 'BLITZEN', 'CUPID',
  'COMET', 'ELVES', 'GIFTS', 'BELLS', 'WORKSHOP', 'GLOVES', 'SNOWFALL', 'HOLIDAY', 'DECEMBER', 'MIDNIGHT',
  'SPARKLE', 'TWINKLE', 'GLITTER', 'PINECONE', 'FRUITCAKE', 'STUFFING', 'SLIPPERS', 'EVERGREEN', 'WISHLIST',
  'DONNER', 'CAROLING', 'PAJAMAS',
];

const PANEL_NAMES = [
  'Tinsel Turbine', 'Jingle Valve', 'Snowglobe Shaker', 'Peppermint Pump', 'Gingerbread Gyro', 'Mistletoe Modulator',
  'Reindeer Recalibrator', 'Eggnog Injector', 'Candy Cane Compressor', 'Sugarplum Sprocket', 'Bauble Booster',
  'Chimney Calibrator', 'Frosty Flux Capacitor', 'Elf-o-Meter', 'Sleigh Bell Synchronizer', 'Holly Hydraulics',
  'Yule Log Igniter', 'Cocoa Condenser', 'Wreath Rotator', 'Stocking Stuffer', 'Nutcracker Nozzle',
  'Twinkle Transmitter', 'Glitter Gasket', 'North Star Navigator', 'Fruitcake Flinger', 'Marshmallow Manifold',
  'Snowball Cannon', 'Icicle Infuser', 'Carol Amplifier', 'Sprinkle Dispenser', 'Present Pressurizer',
  'Grinch Shield', 'Ribbon Reel', 'Chestnut Roaster', 'Polar Pulse', 'Cookie Crumbler', 'Rudolph Nose Dimmer',
  'Blizzard Blower', 'Bow Tightener', 'Antler Aligner', 'Mitten Warmer', 'Scarf Spinner', 'Cracker Snapper',
  'Garland Gauge', 'Pudding Pressure', 'Turkey Thermostat', 'Sprout Sorter', 'Snowflake Splitter', 'Lantern Lever',
  'Toboggan Thruster', 'Workshop Whistle', 'Naughty-List Shredder', 'Nice-List Printer', 'Tree Topper',
  'Advent Accelerator', 'Penguin Polisher', 'Igloo Insulator', 'Wishlist Scanner', 'Pixie Pump', 'Gift Wrapper 3000',
];

const MODE_SETS = [
  ['Merry', 'Jolly', 'Festive'],
  ['Mild', 'Spicy', 'Turbo'],
  ['Naughty', 'Nice'],
  ['Snow', 'Sleet', 'Blizzard'],
  ['Red', 'Green', 'Gold'],
  ['Low', 'High', 'North Pole'],
  ['Elf', 'Santa', 'Rudolph'],
];

const PROFILE_PROMPTS = [
  { id: 'wish', text: 'On my Christmas wish list this year…' },
  { id: 'gift', text: 'The weirdest gift I have ever received…' },
  { id: 'food', text: 'The festive food I could eat every single day…' },
  { id: 'talent', text: 'A hidden talent nobody here knows about…' },
  { id: 'guilty', text: 'My guilty-pleasure Christmas song or movie…' },
  { id: 'tradition', text: "My family's most unusual holiday tradition…" },
  { id: 'kid', text: 'As a kid, I once asked Santa for…' },
  { id: 'dream', text: 'My dream place to spend Christmas…' },
];

const ACT_PROMPTS = [
  'Building a snowman', 'Wrapping a present (badly)', 'Santa stuck in the chimney', 'Ice skating for the first time',
  'Untangling Christmas lights', 'Decorating the Christmas tree', 'A reindeer learning to fly', 'A snowball fight',
  'Opening a disappointing present', 'Pulling a Christmas cracker', 'Eating way too much Christmas dinner',
  'An elf making toys', 'Singing carols door to door', 'Sledding down a hill', 'Shovelling snow',
  'Writing a letter to Santa', 'The Grinch stealing presents', 'A nutcracker soldier marching', 'A melting snowman',
  'Catching snowflakes on your tongue', 'Putting the star on top of the tree', 'Hanging up stockings',
  'Baking Christmas cookies', 'Rudolph showing off his glowing nose', 'Scrooge counting his money',
  'Waking up on Christmas morning', 'Getting tangled in tinsel', 'Hiding presents from the kids',
  'Falling asleep after Christmas lunch', 'Taking an awkward family photo', 'Assembling a toy with no instructions',
  'Santa checking his list twice',
];

const DRAW_PROMPTS = [
  'Snowman', 'Christmas tree', 'Candy cane', 'Reindeer', "Santa's sleigh", 'Gingerbread man', 'Stocking', 'Present',
  'Snowflake', 'Christmas pudding', 'Penguin in a scarf', 'Bell', 'Wreath', 'Star', 'Mittens', 'Chimney',
  'Polar bear', 'Hot chocolate', 'Fireplace', 'Elf hat', 'Angel', 'Bauble', 'Mistletoe', 'Christmas lights',
  'Snow globe', 'Nutcracker', 'Sled', 'Milk and cookies', 'Ice skates', 'Holly', 'Candle', 'Igloo',
];

/* Titles only: performers hum the tune, nobody sings the words. */
const HUM_PROMPTS = [
  'Jingle Bells', 'Deck the Halls', 'Silent Night', 'We Wish You a Merry Christmas', 'Joy to the World',
  'O Christmas Tree', 'The Twelve Days of Christmas', 'Hark! The Herald Angels Sing', 'God Rest Ye Merry Gentlemen',
  'O Come, All Ye Faithful', 'Carol of the Bells', 'Rudolph the Red-Nosed Reindeer', 'Frosty the Snowman',
  'All I Want for Christmas Is You', 'Last Christmas', 'Jingle Bell Rock', 'Let It Snow!', 'Feliz Navidad',
  "Santa Claus Is Comin' to Town", 'Winter Wonderland', "Rockin' Around the Christmas Tree", 'White Christmas',
  'Sleigh Ride', 'The Little Drummer Boy', 'Away in a Manger', 'Dance of the Sugar Plum Fairy',
  'Here Comes Santa Claus', 'We Three Kings',
];

const REINDEER = [
  { name: 'Rudolph', badge: '🔴', color: '#e63946' },
  { name: 'Dasher', badge: '⚡', color: '#f4a261' },
  { name: 'Dancer', badge: '💃', color: '#e76f51' },
  { name: 'Prancer', badge: '🎩', color: '#8d99ae' },
  { name: 'Vixen', badge: '🦊', color: '#ff7b00' },
  { name: 'Comet', badge: '☄️', color: '#4cc9f0' },
  { name: 'Cupid', badge: '💘', color: '#ff70a6' },
  { name: 'Donner', badge: '⛈️', color: '#6c8ebf' },
  { name: 'Blitzen', badge: '🌩️', color: '#9b5de5' },
];

const AVATARS = ['🎅', '🤶', '🧝', '⛄', '🦌', '🐧', '🎄', '🍪', '🎁', '⭐', '🔔', '❄️', '🧦', '🍭', '🦊', '🐻', '🦉', '🍩', '🥕', '🕯️', '🧸', '🎀', '🐿️', '☕'];

const AWARDS = [
  { stat: 'trivia', round: 'trivia', emoji: '🎓', title: 'Professor of Elfonomics', desc: 'Most trivia answers right' },
  { stat: 'emoji', round: 'emoji', emoji: '🔍', title: 'Emoji Whisperer', desc: 'Cracked the most emoji puzzles' },
  { stat: 'words', round: 'scramble', emoji: '💡', title: 'Chief Light Untangler', desc: 'Untangled the most words' },
  { stat: 'panelDone', round: 'panel', emoji: '🔧', title: 'Sleigh Engineer', desc: 'Worked the most controls in Launch Control' },
  { stat: 'panelCalls', round: 'panel', emoji: '📣', title: 'Loudest Elf in the Workshop', desc: 'Got the most of their instructions done' },
  { stat: 'wishes', round: 'wishes', emoji: '🔮', title: 'Mind Reader', desc: 'Best at guessing teammates' },
  { stat: 'perform', round: 'perform', emoji: '🌟', title: 'Star of the Show', desc: 'Most prompts guessed while performing' },
  { stat: 'lineup', round: 'lineup', emoji: '🦌', title: 'Reindeer Wrangler', desc: 'Made the most moves in the Reindeer Lineup' },
];

const FUN_TITLES = [
  { emoji: '🍪', title: 'Cookie Quality Inspector', desc: 'Tirelessly tested every batch' },
  { emoji: '🧦', title: 'Sock Sorter Supreme', desc: 'No stocking left unpaired' },
  { emoji: '🎀', title: 'Bow Specialist', desc: 'Every present looks perfect' },
  { emoji: '☕', title: 'Head of Hot Cocoa', desc: 'Kept the team warm and cheerful' },
  { emoji: '🎶', title: 'Carol Conductor', desc: 'Brought the festive vibes' },
  { emoji: '🧭', title: 'Sleigh Navigator', desc: 'Always knew the way' },
  { emoji: '❄️', title: 'Snowflake Designer', desc: 'No two ideas alike' },
  { emoji: '🕯️', title: 'Keeper of the Glow', desc: 'Kept spirits bright' },
  { emoji: '🥕', title: 'Reindeer Snack Manager', desc: 'Rudolph sends his thanks' },
  { emoji: '🎁', title: 'Wrapping Wizard', desc: 'Never once ran out of tape' },
  { emoji: '⛄', title: 'Snowman Architect', desc: 'Built team spirit from scratch' },
  { emoji: '🔔', title: 'Jingle Specialist', desc: 'Rang in the good times' },
];

const TIERS = [
  { min: 0.9, emoji: '🌟', title: 'Legendary Elves!', text: "Santa's favourite team of all time. The sleigh is so full of Christmas Spirit it's glowing." },
  { min: 0.75, emoji: '🎁', title: 'Christmas is saved, in style!', text: 'The sleigh launches on time with spirit to spare. Santa owes you cookies.' },
  { min: 0.6, emoji: '🛷', title: 'Christmas is saved!', text: 'It was close, but the sleigh is off! Every present will be delivered (a few slightly squashed).' },
  { min: 0.4, emoji: '🦌', title: 'A wobbly take-off…', text: 'The sleigh made it into the air, but a few presents will arrive by post in January.' },
  { min: 0, emoji: '💚', title: 'The Grinch is smirking…', text: "Not enough spirit this time. There's always next year (and a rematch)!" },
];

module.exports = {
  TRIVIA, EMOJI, WORDS, PANEL_NAMES, MODE_SETS, PROFILE_PROMPTS, ACT_PROMPTS, DRAW_PROMPTS, HUM_PROMPTS,
  REINDEER, AVATARS, AWARDS, FUN_TITLES, TIERS,
};
