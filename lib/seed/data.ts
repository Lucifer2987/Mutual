import { createHash } from "node:crypto";
import { CURRENT_USER_ID } from "../config";

type SeedProfile = {
  name: string;
  age: number;
  city: string;
  bio: string;
  interests: string[];
};

const RAW: SeedProfile[] = [
  { name: "Aarav Sharma", age: 21, city: "IIT Bombay", bio: "Building a robot that makes chai. Ask me how it's going (badly).", interests: ["robotics", "chai", "cricket", "standup"] },
  { name: "Ananya Iyer", age: 20, city: "VIT Bhopal", bio: "Carnatic vocalist by morning, debugging by night.", interests: ["music", "coding", "filter coffee"] },
  { name: "Vihaan Mehta", age: 23, city: "Mumbai", bio: "Weekend trekker. Weekday spreadsheet wizard.", interests: ["trekking", "finance", "photography", "biryani"] },
  { name: "Diya Patel", age: 19, city: "Ahmedabad", bio: "Garba champion three years running. Looking for a dance partner.", interests: ["dance", "design", "street food"] },
  { name: "Arjun Nair", age: 22, city: "Kochi", bio: "Will talk football for hours. Kerala Blasters till I die.", interests: ["football", "backwaters", "gaming", "cooking"] },
  { name: "Ishita Gupta", age: 21, city: "Delhi", bio: "Lit major. I'll judge you by your bookshelf (lovingly).", interests: ["books", "poetry", "theatre", "momos"] },
  { name: "Kabir Singh", age: 24, city: "Chandigarh", bio: "Gym, bhangra, repeat. Also make a mean rajma chawal.", interests: ["fitness", "bhangra", "cooking"] },
  { name: "Saanvi Reddy", age: 20, city: "Hyderabad", bio: "Biryani purist. Don't @ me with Lucknowi.", interests: ["food", "badminton", "k-dramas", "art"] },
  { name: "Reyansh Joshi", age: 22, city: "Pune", bio: "Startup intern, sleep enthusiast, Sinhagad sunrise chaser.", interests: ["startups", "cycling", "coffee", "podcasts"] },
  { name: "Myra Kapoor", age: 19, city: "Delhi University", bio: "Debate society. I will win the argument about pineapple pizza.", interests: ["debate", "fashion", "travel"] },
  { name: "Aditya Rao", age: 25, city: "Bengaluru", bio: "Backend engineer. My love language is low latency.", interests: ["coding", "running", "craft beer", "board games"] },
  { name: "Kiara Desai", age: 21, city: "NMIMS Mumbai", bio: "Marketing student who doodles on every napkin.", interests: ["illustration", "marketing", "brunch", "yoga"] },
  { name: "Rohan Verma", age: 23, city: "IIT Delhi", bio: "Quant nerd. Also a decent tabla player, surprisingly.", interests: ["math", "tabla", "chess", "hiking"] },
  { name: "Aadhya Menon", age: 20, city: "Manipal", bio: "Med student. Yes I'll look at that weird mole. No I won't diagnose it.", interests: ["medicine", "swimming", "baking"] },
  { name: "Krishna Pillai", age: 22, city: "Chennai", bio: "Filter coffee > everything. Marina beach walks.", interests: ["coffee", "cricket", "carnatic", "movies"] },
  { name: "Navya Agarwal", age: 18, city: "Jaipur", bio: "First year, figuring it out. Love old havelis and new playlists.", interests: ["architecture", "music", "photography"] },
  { name: "Ayaan Khan", age: 24, city: "Lucknow", bio: "Shayari on demand. Kebab recommendations free.", interests: ["poetry", "food", "history", "football"] },
  { name: "Pari Malhotra", age: 22, city: "Gurugram", bio: "Consultant by day, salsa by night.", interests: ["salsa", "travel", "wine", "reading"] },
  { name: "Ishaan Chatterjee", age: 21, city: "Jadavpur University", bio: "Durga Pujo pandal hopper. Satyajit Ray stan.", interests: ["film", "football", "fish curry", "quizzing"] },
  { name: "Anika Bose", age: 20, city: "Kolkata", bio: "Rabindra sangeet and rock, both. Contradiction is my brand.", interests: ["music", "sketching", "adda"] },
  { name: "Dhruv Kulkarni", age: 23, city: "COEP Pune", bio: "Mechanical engineer who fixes bikes for fun.", interests: ["bikes", "trekking", "misal pav", "f1"] },
  { name: "Riya Saxena", age: 21, city: "BITS Pilani", bio: "Hackathon regular. Will build you an app for your plants.", interests: ["hackathons", "plants", "anime", "coffee"] },
  { name: "Atharv Deshmukh", age: 19, city: "Nagpur", bio: "Orange city kid. Cricket and code.", interests: ["cricket", "coding", "gaming"] },
  { name: "Tara Banerjee", age: 24, city: "Bengaluru", bio: "Product designer. I notice kerning everywhere, sorry.", interests: ["design", "pottery", "cafes", "indie music"] },
  { name: "Shaurya Thakur", age: 22, city: "Shimla", bio: "Mountain boy in the city. Snow > sun.", interests: ["skiing", "hiking", "guitar", "maggi"] },
  { name: "Meera Krishnan", age: 23, city: "IIT Madras", bio: "PhD-in-progress. Bharatanatyam keeps me sane.", interests: ["research", "dance", "reading", "tea"] },
  { name: "Yash Agrawal", age: 20, city: "VIT Bhopal", bio: "Hostel's unofficial DJ. Taking requests (not Bollywood remixes).", interests: ["djing", "basketball", "coding"] },
  { name: "Sara Fernandes", age: 21, city: "Goa", bio: "Beach cleanups, sunsets, and too many dogs.", interests: ["surfing", "dogs", "volunteering", "seafood"] },
  { name: "Vivaan Bhatt", age: 26, city: "Mumbai", bio: "Ad filmmaker. I'll storyboard our first date.", interests: ["film", "photography", "street food", "jazz"] },
  { name: "Avni Sinha", age: 20, city: "Patna", bio: "UPSC aspirant with a soft spot for litti chokha.", interests: ["current affairs", "reading", "cooking"] },
  { name: "Neil D'Souza", age: 22, city: "Christ University", bio: "Theatre kid who grew up. Mostly.", interests: ["theatre", "music", "football", "baking"] },
  { name: "Zara Qureshi", age: 23, city: "Hyderabad", bio: "Data scientist. I'll predict you'll swipe right.", interests: ["data", "calligraphy", "travel", "chai"] },
  { name: "Kunal Shetty", age: 24, city: "Mangaluru", bio: "Ghee roast evangelist. Weekend kayaker.", interests: ["kayaking", "food", "cricket", "podcasts"] },
  { name: "Tanvi Jain", age: 19, city: "Indore", bio: "Poha at 7am, philosophy at 7pm.", interests: ["philosophy", "street food", "journaling"] },
];

const hash = (s: string) => createHash("sha256").update(s).digest("hex");

/** Opaque, stable id: carries no information about the person or their swipes. */
const idFor = (name: string) => "u_" + hash("mutual-seed-id:" + name).slice(0, 10);

export const SEED_ME = {
  id: CURRENT_USER_ID,
  name: "You",
  age: 21,
  photoUrl: `https://picsum.photos/seed/${CURRENT_USER_ID}/600/800`,
  bio: "This is you.",
  city: "VIT Bhopal",
  interests: ["coding", "music", "travel"],
};

/** Sorted by opaque id, so row/insert order is unrelated to the source list or to swipes. */
export const SEED_PROFILES = RAW.map((p) => {
  const id = idFor(p.name);
  return {
    id,
    name: p.name,
    age: p.age,
    photoUrl: `https://picsum.photos/seed/${id}/600/800`,
    bio: p.bio,
    city: p.city,
    interests: p.interests,
  };
}).sort((a, b) => a.id.localeCompare(b.id));

// Who swiped on "me": picked by an independent hash ordering, so it is not
// derivable from id order, list order, or any profile field.
const bySwipeKey = [...SEED_PROFILES].sort((a, b) =>
  hash("mutual-seed-swipe:" + a.id).localeCompare(hash("mutual-seed-swipe:" + b.id)),
);

export const SEED_LIKED_ME = bySwipeKey.slice(0, 10).map((p) => p.id);
export const SEED_PASSED_ME = bySwipeKey.slice(10, 14).map((p) => p.id);
