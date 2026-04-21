import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { initializeApp } from 'firebase/app';
import { 
  initializeFirestore,
  collection, 
  addDoc, 
  serverTimestamp, 
  query, 
  where, 
  getDocs, 
  doc, 
  getDoc, 
  setDoc,
  setLogLevel
} from 'firebase/firestore';
import fs from 'fs';

// Suppress benign gRPC idle stream warnings
setLogLevel('error');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load firebase config
const firebaseConfig = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'firebase-applet-config.json'), 'utf-8'));

const app = initializeApp(firebaseConfig);
const db = initializeFirestore(app, {
  experimentalForceLongPolling: true,
  experimentalAutoDetectLongPolling: false
}, firebaseConfig.firestoreDatabaseId);

async function generateDailySchedule(targetDate: Date) {
  const classicRules = `🎌 গেম ওপেন করার পর থেকে Screen Recording চালু করতে হবে (আবশ্যক) Plane এ ওঠার পর অফ করে দিবেন!
👉 ম্যাচ এ আপনার গেমপ্লে সন্দেহজনক হলে আপনার কাছে ভিডিও চাওয়া হবে। ভিডিও না দিলে প্রাইজ পাবেন না।
⚠️ (Female character) নিয়ে খেলা যাবে না।
⚠️কোন PC প্লেয়ার গ্রহণযোগ্য নয়
⚠️ সঠিক সময়ে মেচ এ জইন করতে না পারলে টাকা ফিরত দেওয়া হবে না।`;

  const csRules = `👉 বোম ও ফ্ল্যাশ ব্যবহার করতে পারবা না!! 
✅ সবধরনের Gun Allow 👈
✅টিমিং করে খেলা যাবে না!
✅ সবাই Solo entry করবা এডমিন ১২৩৪ একদিকে এবং ৫৬৭৮ একদিকে দিয়ে ম্যাচ সাজাবে 👈
✅ম্যাচ "WINNINGS" এর টাকা ম্যাচ শেষ হওয়ার ৩০-৪০ মিনিটের মধ্যে একাউন্টে এড করে দেওয়া হবে।
✅"WITHDRAW" REQUEST এর টাকা রাত ১২ টার মধ্যে ক্লিয়ার হয়ে যাবে
✅ যেকোন সমস্যা বা সহযোগিতার ক্ষেত্রে আমাদের SUPPORT এ যোগাযোগ করতে হবে।
✅ "ADMIN" এর সিদ্ধান্তই চূড়ান্ত সিদ্ধান্ত।`;

  const classicPrizeList = [
    { rank: 'Winner', prize: '90' },
    { rank: '2nd Position', prize: '70' },
    { rank: '3rd Position', prize: '40' },
    { rank: '4th Position', prize: '30' },
    { rank: '5th Position', prize: '20' }
  ];

  const now = new Date();
  console.log(`Generating schedule for ${targetDate.toDateString()}...`);

  for (let hour = 10; hour <= 23; hour++) {
    const formatTime12h = (h: number, m: number) => {
      const ampm = h >= 12 ? 'PM' : 'AM';
      const displayHour = h % 12 || 12;
      const displayMinutes = m.toString().padStart(2, '0');
      return `${displayHour}:${displayMinutes} ${ampm}`;
    };

    // HH:00 -> DUO
    const duoTime = new Date(targetDate);
    duoTime.setHours(hour, 0, 0, 0);
    const duoTimeStr = formatTime12h(hour, 0);
    
    // Only generate if the time is in the future
    if (duoTime > now) {
      if (hour === 15) {
        await addDoc(collection(db, 'matches'), {
          title: `CS MATCH | (4 VS 4) | ${duoTimeStr}`,
          category: 'CLASH_SQUAD',
          type: 'squad',
          maxPlayers: 8,
          prizePool: 400,
          perKill: 0,
          entryFee: 60,
          startTime: duoTime,
          status: 'upcoming',
          version: 'Mobile',
          map: 'Bermuda',
          rules: csRules,
          prizeList: [{ rank: 'Winning Team', prize: '400' }],
          currentPlayers: 0,
          createdAt: serverTimestamp()
        });
      } else {
        await addDoc(collection(db, 'matches'), {
          title: `DUO MATCH | Classic | ${duoTimeStr}`,
          category: 'CLASSIC',
          type: 'duo',
          maxPlayers: 48,
          prizePool: 860,
          perKill: 10,
          entryFee: 50,
          startTime: duoTime,
          status: 'upcoming',
          version: 'Mobile',
          map: 'Bermuda',
          rules: classicRules,
          prizeList: classicPrizeList,
          currentPlayers: 0,
          createdAt: serverTimestamp()
        });
      }
    }

    // HH:30 -> SOLO
    const soloTime = new Date(targetDate);
    soloTime.setHours(hour, 30, 0, 0);
    const soloTimeStr = formatTime12h(hour, 30);
    
    if (soloTime > now) {
      await addDoc(collection(db, 'matches'), {
        title: `SOLO MATCH | Classic | ${soloTimeStr}`,
        category: 'CLASSIC',
        type: 'solo',
        maxPlayers: 48,
        prizePool: 860,
        perKill: 10,
        entryFee: 50,
        startTime: soloTime,
        status: 'upcoming',
        version: 'Mobile',
        map: 'Bermuda',
        rules: classicRules,
        prizeList: classicPrizeList,
        currentPlayers: 0,
        createdAt: serverTimestamp()
      });
    }
  }
}

async function checkAndGenerate() {
  try {
    // Check if auto-scheduler is enabled
    const settingsSnap = await getDoc(doc(db, 'settings', 'global'));
    const isEnabled = settingsSnap.exists() ? settingsSnap.data().autoScheduler !== false : true;
    
    if (!isEnabled) {
      console.log("Auto-scheduler is disabled. Skipping generation.");
      return;
    }

    const now = new Date();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Check if we have matches for the next 6 hours
    const sixHoursLater = new Date(now.getTime() + 6 * 60 * 60 * 1000);
    
    const upcomingMatchesQ = query(
      collection(db, 'matches'),
      where('startTime', '>=', now),
      where('startTime', '<=', sixHoursLater),
      where('category', 'in', ['CLASSIC', 'CLASH_SQUAD'])
    );
    
    const snap = await getDocs(upcomingMatchesQ);
    
    // If fewer than 2 matches in the next 6 hours, generate for today and tomorrow
    if (snap.size < 2) {
      console.log("Few matches found, generating schedule...");
      await generateDailySchedule(today);
      await generateDailySchedule(tomorrow);
    }
  } catch (err) {
    console.error("Scheduler error:", err);
  }
}

async function startServer() {
  const server = express();
  const PORT = 3000;

  // Trust proxy to get the real client IP from headers
  server.set('trust proxy', true);

  // API routes
  server.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    server.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    server.use(express.static(distPath));
    server.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    
    // Run initial check
    checkAndGenerate();
    
    // Run every hour
    setInterval(checkAndGenerate, 1000 * 60 * 60);
  });
}

startServer();
