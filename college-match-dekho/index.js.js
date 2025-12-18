// index.js
// Simple MongoDB + Express backend for college-only matching demo

const express = require('express');
const { MongoClient, ObjectId } = require('mongodb'); // official MongoDB driver

const app = express();
const PORT = 3000; // backend will run on http://localhost:3000

// ---------- 1. MIDDLEWARE SETUP ----------

// Parse JSON bodies from frontend
app.use(express.json());

// Serve static frontend files from "public" folder
// That means index.html will be available at http://localhost:3000
app.use(express.static('public'));

// ---------- 2. MONGODB CONNECTION SETUP ----------

// TODO: replace the string below with your Atlas connection string
// from the Atlas dashboard ("Connect" -> "Connect your application")
const uri = 'mongodb+srv://pushkarpatil:pushkarpatil@collegetinder.mcvccjg.mongodb.net/?appName=collegetinder';

// Create one MongoClient for the whole app
const client = new MongoClient(uri);

// We'll store our database reference here after connection
let db;

// Connect to MongoDB once when the server starts
async function connectToMongo() {
  try {
    await client.connect(); // connect to your cluster
    // Choose a database name, e.g., "college_match_demo"
    db = client.db('college_match_demo');
    console.log('Connected to MongoDB Atlas');

    // Optional: log collections existing (for demo)
    const collections = await db.listCollections().toArray();
    console.log('Existing collections:', collections.map(c => c.name));
  } catch (err) {
    console.error('Error connecting to MongoDB:', err);
    process.exit(1); // stop app if DB fails
  }
}

// ---------- 3. HELPER: EMAIL VALIDATION ----------

// Allow only emails ending in ".ac.in"
function isCollegeEmail(email) {
  return typeof email === 'string' && email.endsWith('.ac.in');
}

// ---------- 4. API ROUTES ----------

// Simple health check route
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Server is running' });
});

// ----- 4.1 Register user -----
// Expected JSON body:
// {
//   "name": "Alice",
//   "email": "alice@college.ac.in"
// }
app.post('/api/register', async (req, res) => {
  try {
    const { name, email } = req.body;

    // Basic validation
    if (!name || !email) {
      return res.status(400).json({ error: 'Name and email are required' });
    }

    if (!isCollegeEmail(email)) {
      return res.status(400).json({ error: 'Email must end with .ac.in (college email only)' });
    }

    // "users" collection will store basic user info
    const usersCollection = db.collection('users');

    // Check if user already exists
    const existing = await usersCollection.findOne({ email });
    if (existing) {
      return res.status(400).json({ error: 'User with this email already registered' });
    }

    // Insert new user document
    const result = await usersCollection.insertOne({
      name,
      email,
      createdAt: new Date()
    });

    // Return created user id
    res.json({
      message: 'User registered successfully',
      userId: result.insertedId
    });
  } catch (err) {
    console.error('Error in /api/register:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ----- 4.2 Create or update profile -----
// Expected JSON body:
// {
//   "userEmail": "alice@college.ac.in",
//   "age": 20,
//   "interests": "music, coding, football",
//   "bio": "CS student at XYZ College"
// }
app.post('/api/profile', async (req, res) => {
  try {
    const { userEmail, age, interests, bio } = req.body;

    if (!userEmail) {
      return res.status(400).json({ error: 'userEmail is required' });
    }

    // Find the user by email in "users" collection
    const usersCollection = db.collection('users');
    const user = await usersCollection.findOne({ email: userEmail });

    if (!user) {
      return res.status(404).json({ error: 'No user found with this email. Register first.' });
    }

    const profilesCollection = db.collection('profiles');

    // Use the user's _id to link profile
    const result = await profilesCollection.updateOne(
      { userId: user._id },
      {
        $set: {
          age: age || null,
          interests: interests || '',
          bio: bio || '',
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );

    res.json({
      message: 'Profile saved successfully',
      userId: user._id,
      upsertedId: result.upsertedId
    });
  } catch (err) {
    console.error('Error in /api/profile:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ----- 4.3 Save swipe / like -----
// Now uses emails instead of userIds
// Expected JSON body:
// {
//   "fromEmail": "alice@college.ac.in",
//   "toEmail": "bob@college.ac.in",
//   "action": "like"
// }
app.post('/api/swipe', async (req, res) => {
  try {
    const { fromEmail, toEmail, action } = req.body;

    if (!fromEmail || !toEmail || !action) {
      return res.status(400).json({ error: 'fromEmail, toEmail and action are required' });
    }

    if (!['like', 'dislike'].includes(action)) {
      return res.status(400).json({ error: 'action must be "like" or "dislike"' });
    }

    const usersCollection = db.collection('users');

    // Find both users by email
    const fromUser = await usersCollection.findOne({ email: fromEmail });
    const toUser = await usersCollection.findOne({ email: toEmail });

    if (!fromUser || !toUser) {
      return res.status(404).json({ error: 'Both users must exist (check emails or register them first).' });
    }

    const swipesCollection = db.collection('swipes');

    const result = await swipesCollection.insertOne({
      fromUserId: fromUser._id,
      toUserId: toUser._id,
      fromEmail,
      toEmail,
      action,
      createdAt: new Date()
    });

    res.json({
      message: 'Swipe recorded',
      swipeId: result.insertedId
    });
  } catch (err) {
    console.error('Error in /api/swipe:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});


// ----- 4.4 List all users (for demo) -----
// This helps show MongoDB usage clearly
app.get('/api/users', async (req, res) => {
  try {
    const usersCollection = db.collection('users');
    const users = await usersCollection.find({}).toArray();
    res.json(users);
  } catch (err) {
    console.error('Error in /api/users:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ----- 4.5 List all swipes (for demo) -----
app.get('/api/swipes', async (req, res) => {
  try {
    const swipesCollection = db.collection('swipes');
    const swipes = await swipesCollection.find({}).toArray();
    res.json(swipes);
  } catch (err) {
    console.error('Error in /api/swipes:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ---------- 5. START SERVER AFTER DB CONNECTION ----------

connectToMongo().then(() => {
  app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
  });
});
