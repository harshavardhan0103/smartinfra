// =====================================================================
//  SMARTINFRA — settings you can edit
//  After editing on GitHub, click "Commit changes". The live site
//  updates in about a minute.
// =====================================================================
export default {

  // 1) FIREBASE — connected to the SMARTINFRA Firebase project (smartinfra-990ca).
  //    Until the apiKey below is filled in, the site runs in DEMO MODE (sign-in simulated, data stays on each device).
  //    Copy it from: Firebase console → ⚙ Project settings → General → "Web API Key",
  //    then replace PASTE_API_KEY_HERE with it (keep the quotes) and click "Commit changes".
  firebase: {
    apiKey: "AIzaSyDRQVY_vpSgs33e9cffEV-WQy7Ifmoxzcc",
    authDomain: "smartinfra-990ca.firebaseapp.com",
    projectId: "smartinfra-990ca",
    storageBucket: "smartinfra-990ca.firebasestorage.app",
    messagingSenderId: "380855289870",
    appId: "1:380855289870:web:ff132d67e829641104d45f"
  },

  // 2) Only emails ending in this domain can use the system.
  allowedDomain: "woxsen.edu.in",

  // 3) Maintenance staff: these people get the staff task board and can still switch to the student view.
  //    Use lowercase emails. If you change this list, change the same list in firestore.rules too.
  staffEmails: ["veeresh.biradar@woxsen.edu.in", "harsha.vardhan@woxsen.edu.in"],

  // 4) Buildings and floors shown in the report form.
  buildings: ["SOT Block", "Law Block", "Tower 5", "Library", "Cafeteria", "Admin Block", "Hostel", "Sports Complex", "Other"],
  floors: ["Ground floor", "1st floor", "2nd floor", "3rd floor", "4th floor", "5th floor", "6th floor", "7th floor", "8th floor", "9th floor", "10th floor"],

  // 5) QR stickers. Each code becomes a sticker on qr.html.
  //    Scanning it opens the report form with this location filled in.
  qrLocations: {
    "T5-616":   { b: "Tower 5",   f: "6th floor", r: "Room 616" },
    "SOT-F302": { b: "SOT Block", f: "3rd floor", r: "Room F302" },
    "LAW-G":    { b: "Law Block", f: "Ground floor", r: "" }        // whole floor: the student types the room
  },

  // 6) Notices shown on the student dashboard (leave the list empty to hide them).
  notices: [
    { title: "QR stickers are live", text: "Scan the SMARTINFRA sticker in Law Block · Ground floor, Tower 5 · Room 616 or SOT Block · Room F302 to report a problem in seconds." }
  ]
};
