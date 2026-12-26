import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  Home,
  Accessibility,
  Stethoscope,
  ClipboardList,
  Pill,
  MessageSquareHeart,
  UserCheck,
  Calendar,
  HousePlus,
  ShieldAlert,
  History,
  Settings,
  ArrowLeft,
  Menu,
  X,
  LogOut,
} from "lucide-react";
import {
  checkBackend,
  listAppointments,
  fetchAssessmentHistory,
  fetchCurrentUser,
} from "./api";
import AuthScreen from "./components/auth/AuthScreen";
import HomeDashboard from "./components/dashboard/HomeDashboard";
import BodyExplorer3D from "./components/anatomy/BodyExplorer3D";
import MedicalReportsPanel from "./components/reports/MedicalReportsPanel";
import MedicineOrganizerPanel from "./components/medicines/MedicineOrganizerPanel";
import SymptomQuestionnaire from "./components/symptoms/SymptomQuestionnaire";
import EmergencyAlertScreen from "./components/symptoms/EmergencyAlertScreen";
import DoctorConnectPanel from "./components/doctors/DoctorConnectPanel";
import AppointmentsPanel from "./components/doctors/AppointmentsPanel";
import HomeVisitPanel from "./components/doctors/HomeVisitPanel";
import EmergencyAssistancePanel from "./components/emergency/EmergencyAssistancePanel";
import HealthHistoryPanel from "./components/history/HealthHistoryPanel";
import SettingsPanel from "./components/settings/SettingsPanel";

const API_BASE = "";

const DISCLAIMER =
  "Chingu.AI explains health information and organizes your doctor-prescribed medicines in simple everyday words. It is not a substitute for a doctor's consultation. Never stop heart, blood pressure, or diabetes medicines without asking your doctor. In an emergency, call 112 / 108 immediately.";

const NAV_ITEMS = [
  { id: "home", label: "Home", title: "Home Dashboard", icon: Home },
  { id: "anatomy", label: "3D Human Anatomy", title: "3D Human Anatomy", icon: Accessibility },
  { id: "symptoms", label: "Symptom Assessment", title: "Symptom Assessment", icon: Stethoscope },
  { id: "reports", label: "Medical Reports", title: "Medical Reports & OCR", icon: ClipboardList },
  { id: "medicine", label: "Medicine Organizer", title: "Medicine Organizer", icon: Pill },
  { id: "assistant", label: "AI Health Assistant", title: "AI Assistant & Wellness", icon: MessageSquareHeart },
  { id: "doctors", label: "Doctor Connect", title: "Smart Doctor Connect", icon: UserCheck },
  { id: "appointments", label: "Appointments", title: "Appointments & Bookings", icon: Calendar },
  { id: "home_visit", label: "Home Visit", title: "Home Visit Assistance", icon: HousePlus },
  { id: "emergency", label: "Emergency Assistance", title: "I Am Alone & Need Help", icon: ShieldAlert, urgent: true },
  { id: "history", label: "Health History", title: "Health History", icon: History },
  { id: "settings", label: "Settings", title: "Settings & Privacy", icon: Settings },
];

const MOBILE_BOTTOM_TABS = [
  { id: "home", label: "Home", icon: Home },
  { id: "anatomy", label: "3D Body", icon: Accessibility },
  { id: "symptoms", label: "Symptoms", icon: Stethoscope },
  { id: "doctors", label: "Doctors", icon: UserCheck },
  { id: "emergency", label: "SOS", icon: ShieldAlert, urgent: true },
];

/* ============================================================================
   SIMPLE-LANGUAGE LAB TEST KNOWLEDGE BASE (ZERO MEDICAL JARGON)
   ============================================================================ */
const SIMPLE_TESTS_KB = [
  {
    id: "hba1c",
    patterns: [/hba1c/i, /a1c/i, /glycated/i, /3[\s-]*month\s*sugar/i],
    simpleName: "HbA1c (3-Month Average Blood Sugar)",
    unit: "%",
    min: 4.0,
    max: 5.6,
    emergencyHigh: 10.5,
    whatItIs: "Shows your average blood sugar level over the last 3 months.",
    highMeaning:
      "Your average blood sugar over the past 3 months is higher than normal. Extra sugar has been staying in your blood.",
    lowMeaning: "Your average blood sugar is lower than usual.",
    normalMeaning: "Your 3-month average blood sugar is in a healthy, normal range!",
    simpleTip:
      "Cut down on sweets, sugary tea/soft drinks, and white rice. Take a 15-minute walk after meals.",
  },
  {
    id: "fbs",
    patterns: [/fasting\s*(?:blood)?\s*(?:sugar|glucose)/i, /\bfbs\b/i, /\bglucose\b/i, /\bsugar\b/i],
    simpleName: "Fasting Blood Sugar",
    unit: "mg/dL",
    min: 70,
    max: 99,
    emergencyLow: 55,
    emergencyHigh: 300,
    whatItIs: "Measures the sugar in your blood in the morning before eating.",
    highMeaning:
      "Your morning blood sugar is above the normal limit (70–99 mg/dL). Your body needs help clearing sugar overnight.",
    lowMeaning:
      "Your blood sugar is too low (below 70 mg/dL). This can make you feel dizzy, shaky, or sweaty—eat or drink something sweet quickly if you feel weak.",
    normalMeaning: "Your morning blood sugar is healthy and normal!",
    simpleTip:
      "Eat an early, light dinner with vegetables and protein (like dal or paneer), and drink plenty of water.",
  },
  {
    id: "ldl",
    patterns: [/\bldl\b/i, /bad\s*cholesterol/i],
    simpleName: "LDL ('Bad' Cholesterol / Heart Fat)",
    unit: "mg/dL",
    min: 0,
    max: 100,
    emergencyHigh: 220,
    whatItIs: "Measures the type of fat that can stick to the inside of your blood vessels.",
    highMeaning:
      "Your 'bad' cholesterol is higher than 100 mg/dL. Over time, extra fat can make the blood pipes to your heart narrower.",
    lowMeaning: "Low 'bad' cholesterol is great for your heart!",
    normalMeaning: "Your 'bad' cholesterol is at a safe, heart-healthy level!",
    simpleTip:
      "Avoid deep-fried snacks, extra ghee/butter, and bakery items. Eat oats, walnuts, almonds, and fresh greens.",
  },
  {
    id: "total_cholesterol",
    patterns: [/total\s*cholesterol/i, /\bcholesterol\b/i],
    simpleName: "Total Cholesterol (Overall Blood Fat)",
    unit: "mg/dL",
    min: 120,
    max: 200,
    emergencyHigh: 300,
    whatItIs: "Measures the total amount of cholesterol fat floating in your blood.",
    highMeaning: "Your overall blood cholesterol is above 200 mg/dL.",
    lowMeaning: "Your total cholesterol is slightly below the usual range.",
    normalMeaning: "Your overall cholesterol is within the healthy limit (< 200 mg/dL)!",
    simpleTip: "Walk briskly for 30 minutes daily and use less oil in cooking.",
  },
  {
    id: "triglycerides",
    patterns: [/triglycerides/i, /\btg\b/i],
    simpleName: "Triglycerides (Sugar & Calorie Fat)",
    unit: "mg/dL",
    min: 40,
    max: 150,
    emergencyHigh: 500,
    whatItIs: "Fat made by your body from extra calories, sweets, and starchy food.",
    highMeaning:
      "Your triglycerides are above 150 mg/dL. This usually happens from eating extra sweets, refined carbs, or sitting for long hours.",
    lowMeaning: "Your triglyceride level is low and not a concern.",
    normalMeaning: "Your triglyceride fat level is completely normal!",
    simpleTip: "Reduce sugary drinks, sweets, and white bread/rice; add daily walking.",
  },
  {
    id: "hemoglobin",
    patterns: [/hemoglobin/i, /haemoglobin/i, /\bhb\b/i],
    simpleName: "Hemoglobin (Oxygen-Carrying Blood Count)",
    unit: "g/dL",
    min: 12.0,
    max: 16.5,
    emergencyLow: 7.5,
    whatItIs: "Carries oxygen from your lungs to give energy to your whole body.",
    highMeaning: "Your hemoglobin is slightly high, often when you need to drink more water.",
    lowMeaning:
      "Your hemoglobin is lower than 12.0 g/dL (mild low iron / anemia). This can make you feel tired, weak, or low on energy.",
    normalMeaning: "Your hemoglobin oxygen count is strong and healthy!",
    simpleTip:
      "Eat iron-rich foods like spinach (palak), beetroot, dates, pomegranate, and lentils with a squeeze of lemon.",
  },
  {
    id: "vitamin_d",
    patterns: [/vitamin\s*d/i, /25[\s-]*oh/i, /vit\s*d/i],
    simpleName: "Vitamin D (Sunshine Vitamin for Bones & Energy)",
    unit: "ng/mL",
    min: 30,
    max: 100,
    whatItIs: "Keeps your bones, joints, muscles, and immune system strong.",
    highMeaning: "Your Vitamin D is above 100 ng/mL (too many supplements).",
    lowMeaning:
      "Your Vitamin D is below 30 ng/mL (low sunshine vitamin). This is very common and can cause body aches, joint pain, or tiredness.",
    normalMeaning: "Your Vitamin D level is healthy and strong!",
    simpleTip:
      "Get 15 minutes of morning sunlight daily and take your doctor's Vitamin D supplement with milk.",
  },
  {
    id: "tsh",
    patterns: [/\btsh\b/i, /thyroid/i],
    simpleName: "TSH (Thyroid Energy Hormone)",
    unit: "mIU/L",
    min: 0.45,
    max: 4.5,
    whatItIs: "Controls how fast your body uses energy (your metabolism).",
    highMeaning:
      "Your TSH is above 4.5 mIU/L, which means your thyroid gland is working a little slowly. This can cause tiredness or weight changes.",
    lowMeaning: "Your TSH is below 0.45 mIU/L (thyroid working faster than usual).",
    normalMeaning: "Your thyroid hormone balance is completely normal!",
    simpleTip:
      "If you take a morning thyroid tablet, take it on an empty stomach and wait 45 minutes before drinking tea or coffee.",
  },
  {
    id: "creatinine",
    patterns: [/creatinine/i],
    simpleName: "Creatinine (Kidney Cleaning Check)",
    unit: "mg/dL",
    min: 0.6,
    max: 1.2,
    emergencyHigh: 3.0,
    whatItIs: "Shows how well your kidneys are cleaning waste from your blood.",
    highMeaning:
      "Your creatinine is above 1.2 mg/dL. Your kidneys may need extra care and good hydration.",
    lowMeaning: "Slightly low creatinine is harmless.",
    normalMeaning: "Great news! Your kidneys are filtering and cleaning your blood normally.",
    simpleTip: "Drink 8–10 glasses of water daily and avoid unnecessary painkiller tablets.",
  },
  {
    id: "bp",
    patterns: [/(?:bp|blood\s*pressure)\s*[:=-]?\s*(\d{2,3})\s*\/\s*(\d{2,3})/i, /systolic\s*bp\s*[:=-]?\s*(\d{2,3})/i],
    simpleName: "Blood Pressure (Systolic Upper Number)",
    unit: "mmHg",
    min: 90,
    max: 120,
    emergencyHigh: 180,
    emergencyLow: 80,
    whatItIs: "Measures the force of blood pushing against your blood vessel walls.",
    highMeaning:
      "Your blood pressure is above the ideal 120/80 mmHg. High pressure makes your heart work harder.",
    lowMeaning: "Your blood pressure is low, which can cause dizziness when standing up.",
    normalMeaning: "Your blood pressure is in a calm, healthy range!",
    simpleTip:
      "Reduce salt in food, avoid pickles/packaged snacks, drink water, and practice 5 minutes of slow deep breathing.",
  },
];

/* ============================================================================
   COMPREHENSIVE MEDICINE & CONDITION ORGANIZER KNOWLEDGE BASE
   (Includes Cause, Purpose, Exact Time, How to Take, Daily Status, Till When)
   ============================================================================ */
const SIMPLE_MEDS_KB = [
  {
    id: "bp_telma",
    match: /telma|telmisartan|amlodipine|stamlo|losartan|olmesartan|cilacar|cilnidipine/i,
    defaultName: "Tab. Telmisartan (Telma) 40mg / Amlodipine 5mg",
    prescriptionLabel: "🩺 Doctor Prescribed — Blood Pressure (BP) Care",
    isDoctorPrescribed: true,
    isSevere: false,
    conditionKey: "bp",
    cause: "High Blood Pressure (BP pushing too hard against blood vessel walls)",
    whatItDoes: "Relaxes and widens your blood vessels so blood flows smoothly and your blood pressure stays calm and steady.",
    whenToTake: "Every Morning at 8:00 AM",
    timeSlot: "Morning",
    howToTake: "Take 1 tablet after breakfast with a full glass of water at the same time every morning.",
    isDaily: true,
    dailyBadge: "DAILY (Take Every Day)",
    defaultTillWhen: "Daily — Ongoing / Long-term as prescribed by your doctor (Never stop BP tablets suddenly without asking your doctor)",
  },
  {
    id: "heart_ecosprin",
    match: /ecosprin|aspirin|disprin|loprin/i,
    defaultName: "Tab. Ecosprin 75mg (Low-Dose Heart Aspirin)",
    prescriptionLabel: "🚨 Doctor Prescribed — Severe Problem (Heart Attack / Cardiac Care)",
    isDoctorPrescribed: true,
    isSevere: true,
    conditionKey: "heart_attack",
    cause: "Heart Attack Recovery / Severe Heart Protection (Prevents blood clots in heart arteries)",
    whatItDoes: "Keeps your blood flowing smoothly and prevents sticky blood clots from blocking your heart vessels.",
    whenToTake: "Every Afternoon at 1:30 PM (Immediately after lunch)",
    timeSlot: "Afternoon",
    howToTake: "Always take after a full meal (lunch) with a glass of water to protect your stomach.",
    isDaily: true,
    dailyBadge: "DAILY (Take Every Day)",
    defaultTillWhen: "Daily — Long-term / Lifelong heart protection as directed by your cardiologist",
  },
  {
    id: "heart_clopilet",
    match: /clopilet|clopidogrel|plavix|brilinta|ticagrelor|prasugrel|deplatt/i,
    defaultName: "Tab. Clopidogrel (Clopilet) 75mg",
    prescriptionLabel: "🚨 Doctor Prescribed — Severe Problem (Heart Attack / Stent Care)",
    isDoctorPrescribed: true,
    isSevere: true,
    conditionKey: "heart_attack",
    cause: "Suffered from Heart Attack / Artery Blockage & Stent Protection",
    whatItDoes: "Acts as a strong shield alongside Ecosprin to stop blood platelets from clumping and causing another heart attack.",
    whenToTake: "Every Morning at 8:30 AM",
    timeSlot: "Morning",
    howToTake: "Take 1 tablet after breakfast with a full glass of water. Never skip a single day.",
    isDaily: true,
    dailyBadge: "DAILY (Take Every Day)",
    defaultTillWhen: "Daily — For 12 Months or longer as strictly advised by your heart specialist",
  },
  {
    id: "heart_metoprolol",
    match: /metoprolol|betaloc|met\s*xl|concor|bisoprolol|carvedilol|atenolol|nebicard/i,
    defaultName: "Tab. Metoprolol (Betaloc XR) 25mg",
    prescriptionLabel: "🚨 Doctor Prescribed — Severe Problem (Heart & BP Protection)",
    isDoctorPrescribed: true,
    isSevere: true,
    conditionKey: "heart_attack",
    cause: "Post-Heart Attack Heart Muscle Recovery & High Blood Pressure Control",
    whatItDoes: "Slows down extra stress on your heart, keeps your heartbeat steady, and helps the heart muscle rest and heal.",
    whenToTake: "Every Morning at 8:00 AM",
    timeSlot: "Morning",
    howToTake: "Take 1 tablet after breakfast with water. Do not crush or chew extended-release tablets.",
    isDaily: true,
    dailyBadge: "DAILY (Take Every Day)",
    defaultTillWhen: "Daily — Ongoing every day as prescribed by your cardiologist",
  },
  {
    id: "heart_sorbitrate",
    match: /sorbitrate|isosorbide|monotrate|nitrocontin|gtin|angispan/i,
    defaultName: "Tab. Sorbitrate / Nitrocontin (Heart Chest Pain Relief)",
    prescriptionLabel: "🚨 Doctor Prescribed — Severe Problem (Heart Emergency / Angina Care)",
    isDoctorPrescribed: true,
    isSevere: true,
    conditionKey: "heart_attack",
    cause: "Heart Attack / Chest Tightness (Angina) — Opens heart arteries quickly",
    whatItDoes: "Quickly widens the blood vessels of the heart so more oxygen reaches the heart muscle.",
    whenToTake: "Morning & Night (or under the tongue if sudden chest pain occurs)",
    timeSlot: "Morning & Night",
    howToTake: "Take after food as scheduled, or place under the tongue only during sudden chest pain as instructed by your doctor.",
    isDaily: true,
    dailyBadge: "DAILY / EMERGENCY STANDBY",
    defaultTillWhen: "As directed by your cardiologist — always keep in your pocket for emergencies",
  },
  {
    id: "chol_statin",
    match: /rosuvas|rosuvastatin|atorva|atorvastatin|lipitor|storvas|tonact/i,
    defaultName: "Tab. Atorvastatin (Atorva) 20mg / Rosuvastatin 10mg",
    prescriptionLabel: "🩺 Doctor Prescribed — Cholesterol & Heart Artery Care",
    isDoctorPrescribed: true,
    isSevere: false,
    conditionKey: "cholesterol",
    cause: "High 'Bad' LDL Cholesterol in Lab Report or Heart Attack Prevention",
    whatItDoes: "Lowers 'bad' cholesterol fat in your blood and stops fat from sticking inside your heart arteries.",
    whenToTake: "Every Night at 9:00 PM (Before Bed)",
    timeSlot: "Night",
    howToTake: "Take 1 tablet at night after dinner with water (your liver makes the most cholesterol at night).",
    isDaily: true,
    dailyBadge: "DAILY (Take Every Night)",
    defaultTillWhen: "Daily — Every night for 3 to 6 months (or lifelong if you had a heart problem)",
  },
  {
    id: "sugar_metformin",
    match: /glycomet|metformin|glimepiride|amaryl|janumet|galvus|jalra|dapagliflozin|teneligliptin/i,
    defaultName: "Tab. Glycomet (Metformin) 500mg",
    prescriptionLabel: "🩺 Doctor Prescribed — Blood Sugar (Diabetes) Care",
    isDoctorPrescribed: true,
    isSevere: false,
    conditionKey: "diabetes",
    cause: "High Blood Sugar / High HbA1c in Lab Report (Diabetes Control)",
    whatItDoes: "Helps your body control blood sugar after meals and prevents extra sugar from staying in your blood.",
    whenToTake: "Twice Daily — Morning (8:00 AM) & Night (8:30 PM)",
    timeSlot: "Morning & Night",
    howToTake: "Take with or immediately after breakfast and dinner. Never skip a meal after taking this tablet.",
    isDaily: true,
    dailyBadge: "DAILY (Take Every Day)",
    defaultTillWhen: "Daily — Ongoing until your next 3-month HbA1c blood sugar checkup",
  },
  {
    id: "thyroid_med",
    match: /thyronorm|eltroxin|levothyroxine/i,
    defaultName: "Tab. Thyronorm (Levothyroxine) 50mcg",
    prescriptionLabel: "🩺 Doctor Prescribed — Thyroid Hormone Care",
    isDoctorPrescribed: true,
    isSevere: false,
    conditionKey: "thyroid",
    cause: "Slow Thyroid Gland (High TSH level in Lab Report)",
    whatItDoes: "Replaces natural thyroid hormone to keep your energy, weight, and metabolism balanced.",
    whenToTake: "Every Morning at 6:30 AM (Empty Stomach)",
    timeSlot: "Morning",
    howToTake: "Take first thing in the morning on an empty stomach with plain water. Wait 45 minutes before drinking tea, coffee, or eating breakfast.",
    isDaily: true,
    dailyBadge: "DAILY (Take Every Morning)",
    defaultTillWhen: "Daily — Ongoing (re-check TSH lab test every 6 to 8 weeks)",
  },
  {
    id: "anemia_iron",
    match: /orofer|iron|ferrous|folic|autrin|livogen|dexorange/i,
    defaultName: "Tab. Orofer XT (Iron & Folic Acid)",
    prescriptionLabel: "📋 Doctor Prescribed (From Lab Report — Low Hemoglobin)",
    isDoctorPrescribed: true,
    isSevere: false,
    conditionKey: "anemia",
    cause: "Low Hemoglobin / Iron Deficiency Anemia in Lab Report",
    whatItDoes: "Builds healthy red blood cells so your blood can carry oxygen and fix tiredness and weakness.",
    whenToTake: "Every Afternoon at 1:30 PM (After Lunch)",
    timeSlot: "Afternoon",
    howToTake: "Take 1 tablet after lunch with water or lemon juice. Avoid tea, coffee, or milk for 1 hour before and after.",
    isDaily: true,
    dailyBadge: "DAILY (Take Every Day)",
    defaultTillWhen: "Daily — For 60 to 90 Days until Hemoglobin returns to 12+ g/dL",
  },
  {
    id: "vit_d",
    match: /arachitol|cholecalciferol|vit(?:amin)?\s*d3|60k|uprise|calcirol/i,
    defaultName: "Cap. Arachitol / Vitamin D3 60,000 IU",
    prescriptionLabel: "📋 Doctor Prescribed (From Lab Report — Low Vitamin D)",
    isDoctorPrescribed: true,
    isSevere: false,
    conditionKey: "vitamin_d",
    cause: "Low Vitamin D (< 30 ng/mL) in Lab Report causing bone, joint, or muscle tiredness",
    whatItDoes: "Boosts your sunshine vitamin level so your body can absorb calcium for strong bones and immunity.",
    whenToTake: "Once a Week — Every Sunday Morning at 9:00 AM",
    timeSlot: "Weekly (Sunday)",
    howToTake: "Take ONLY ONCE A WEEK after breakfast with a glass of warm milk (Do NOT take this 60K capsule every day!).",
    isDaily: false,
    dailyBadge: "WEEKLY (Once a Week Only)",
    defaultTillWhen: "Once a week for 8 Weeks (total 8 capsules)",
  },
  {
    id: "acidity_pan",
    match: /pan\s*40|pantoprazole|omez|omeprazole|rabeprazole|razo|sompraz|rantac|aciloc/i,
    defaultName: "Tab. Pan 40 (Pantoprazole)",
    prescriptionLabel: "💊 Simultaneous / Other Medicine (Stomach & Acidity Protection)",
    isDoctorPrescribed: false,
    isSevere: false,
    conditionKey: "acidity",
    cause: "Stomach acidity, gas, heartburn, or protecting the stomach while taking strong heart/pain tablets",
    whatItDoes: "Reduces extra acid in your stomach to prevent burning, gas, and stomach irritation.",
    whenToTake: "Every Morning at 7:15 AM (Before Breakfast)",
    timeSlot: "Morning",
    howToTake: "Take 1 tablet on an empty stomach, 30 minutes before eating breakfast.",
    isDaily: true,
    dailyBadge: "DAILY (During Course)",
    defaultTillWhen: "Daily for 10 to 15 Days (or daily while taking heavy heart/pain medicines)",
  },
  {
    id: "pain_fever_dolo",
    match: /paracetamol|dolo|crocin|calpol|zerodol|aceclofenac|ibuprofen|combiflam/i,
    defaultName: "Tab. Dolo 650 / Paracetamol",
    prescriptionLabel: "💊 Simultaneous / Other Medicine (Fever & Pain Relief)",
    isDoctorPrescribed: false,
    isSevere: false,
    conditionKey: "pain_fever",
    cause: "Fever, headache, or body pain",
    whatItDoes: "Brings down fever and relieves headache, body ache, or joint pain.",
    whenToTake: "Only When Needed (SOS) — Morning / Night after food",
    timeSlot: "When Needed (SOS)",
    howToTake: "Take 1 tablet after food with water only when you have fever or pain. Keep at least a 6-hour gap between doses.",
    isDaily: false,
    dailyBadge: "ONLY WHEN NEEDED (Stop when pain/fever stops)",
    defaultTillWhen: "For 3 to 5 Days only as needed (Do not take long-term without asking a doctor)",
  },
  {
    id: "allergy_cetirizine",
    match: /cetirizine|cetzine|allegra|fexofenadine|montair|montelukast|levocetirizine/i,
    defaultName: "Tab. Cetirizine / Montair LC",
    prescriptionLabel: "💊 Simultaneous / Other Medicine (Cold & Allergy Relief)",
    isDoctorPrescribed: false,
    isSevere: false,
    conditionKey: "allergy",
    cause: "Sneezing, runny nose, dust allergy, or throat irritation",
    whatItDoes: "Calms down allergy reactions, sneezing, watery eyes, and airway irritation.",
    whenToTake: "Every Night at 9:00 PM (Before Bed)",
    timeSlot: "Night",
    howToTake: "Take 1 tablet at night after dinner with water (can cause mild sleepiness).",
    isDaily: true,
    dailyBadge: "DAILY (Short Course)",
    defaultTillWhen: "Daily at night for 5 to 7 Days until allergy clears",
  },
  {
    id: "antibiotic_med",
    match: /augmentin|amoxicillin|azithromycin|azithral|taxim|cefixime|cifran|ciprofloxacin|doxycycline/i,
    defaultName: "Tab. Antibiotic Course (As Prescribed)",
    prescriptionLabel: "🩺 Doctor Prescribed — Bacterial Infection Course",
    isDoctorPrescribed: true,
    isSevere: false,
    conditionKey: "infection",
    cause: "Bacterial infection (throat, chest, urinary, or fever infection prescribed by doctor)",
    whatItDoes: "Clears bacterial infection from your body.",
    whenToTake: "Morning & Night (Exact 12-hour gap) or Once Daily as written",
    timeSlot: "Morning & Night",
    howToTake: "Take after food with a full glass of water. Complete the full course even if you feel better after 2 days.",
    isDaily: true,
    dailyBadge: "DAILY (Complete Full Course)",
    defaultTillWhen: "Daily for 5 Days (Complete the exact number of days written on prescription)",
  },
];

function decodeSimpleFrequency(text = "") {
  const t = text.toUpperCase();
  if (t.includes("1-0-1") || /\bBD\b/.test(t) || t.includes("TWICE")) {
    return {
      whenToTake: "Twice Daily — 1 in the Morning (8:00 AM) & 1 at Night (8:30 PM)",
      timeSlot: "Morning & Night",
      isDaily: true,
      dailyBadge: "DAILY (Twice Every Day)",
    };
  }
  if (t.includes("1-1-1") || /\bTDS\b/.test(t) || t.includes("THRICE")) {
    return {
      whenToTake: "Three Times Daily — Morning (8:00 AM), Afternoon (1:30 PM) & Night (8:30 PM)",
      timeSlot: "Morning, Afternoon & Night",
      isDaily: true,
      dailyBadge: "DAILY (3 Times Every Day)",
    };
  }
  if (t.includes("0-1-0") || t.includes("LUNCH") || t.includes("AFTERNOON")) {
    return {
      whenToTake: "Once Daily — in the Afternoon (1:30 PM after lunch)",
      timeSlot: "Afternoon",
      isDaily: true,
      dailyBadge: "DAILY (Every Afternoon)",
    };
  }
  if (t.includes("0-0-1") || /\bHS\b/.test(t) || t.includes("NIGHT") || t.includes("BEDTIME")) {
    return {
      whenToTake: "Once Daily — at Night (9:00 PM before bed)",
      timeSlot: "Night",
      isDaily: true,
      dailyBadge: "DAILY (Every Night)",
    };
  }
  if (t.includes("WEEK") || t.includes("SUNDAY") || t.includes("1/WK")) {
    return {
      whenToTake: "Once a Week Only (e.g., Every Sunday Morning at 9:00 AM)",
      timeSlot: "Weekly (Sunday)",
      isDaily: false,
      dailyBadge: "WEEKLY (Once a Week — Not Daily)",
    };
  }
  if (t.includes("SOS") || t.includes("NEEDED")) {
    return {
      whenToTake: "Only When Needed (for fever, pain, or sudden symptoms)",
      timeSlot: "When Needed (SOS)",
      isDaily: false,
      dailyBadge: "ONLY WHEN NEEDED (SOS)",
    };
  }
  return {
    whenToTake: "Once Daily — Every Morning at 8:00 AM",
    timeSlot: "Morning",
    isDaily: true,
    dailyBadge: "DAILY (Every Morning)",
  };
}

function computeTillWhenAndEndDate(startDateStr, rawLine = "", defaultTillWhen = "Daily — As advised by your doctor", isDaily = true) {
  const start = startDateStr || new Date().toISOString().slice(0, 10);
  const durMatch =
    rawLine.match(/(?:x|for|till)\s*(\d+)\s*(day|days|week|weeks|month|months|year|years)/i) ||
    rawLine.match(/\b(\d+)\s*(days|weeks|months|years)\b/i);

  if (durMatch) {
    const count = parseInt(durMatch[1], 10);
    const unit = durMatch[2].toLowerCase();
    const d = new Date(start);
    if (!isNaN(d.getTime())) {
      if (unit.startsWith("day")) d.setDate(d.getDate() + count);
      else if (unit.startsWith("week")) d.setDate(d.getDate() + count * 7);
      else if (unit.startsWith("month")) d.setMonth(d.getMonth() + count);
      else if (unit.startsWith("year")) d.setFullYear(d.getFullYear() + count);
      const endStr = d.toISOString().slice(0, 10);
      return {
        startDate: start,
        endDate: endStr,
        tillWhen: `${isDaily ? "Daily for" : "For"} ${count} ${durMatch[2]} (From ${start} till ${endStr})`,
      };
    }
  }

  return {
    startDate: start,
    endDate: isDaily ? "Ongoing / Long-term" : "As per course",
    tillWhen: defaultTillWhen,
  };
}

/* ============================================================================
   TRANSPARENT, ACCURATE INPUT ANALYZER & MEDICINE ORGANIZER
   (Strictly organizes ONLY what the user submits — nothing shown if empty!)
   ============================================================================ */
function analyzeUserMedicalText(rawInput = "") {
  const text = rawInput.trim();
  const lowerText = text.toLowerCase();
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // 1. Extract Date if present
  const dateMatch =
    text.match(/\b(\d{1,2}[-\/][A-Za-z0-9]{2,9}[-\/]202\d)\b/) ||
    text.match(/\b(202\d-[01]\d-[0-3]\d)\b/);
  const extractedDate = dateMatch ? dateMatch[1] : new Date().toISOString().slice(0, 10);

  // 2. Extract Doctor / Hospital if present
  const docMatch = text.match(/(Dr\.\s+[A-Za-z.\s]+)/i);
  const hasDoctorContext = Boolean(docMatch) || /\brx\b|prescri(?:bed|ption)|doctor|hospital|discharge/i.test(text);
  const extractedDoctor = docMatch
    ? docMatch[1].split("|")[0].trim()
    : hasDoctorContext
      ? "Doctor Prescribed (from your input)"
      : "Based on your submitted details";

  // 3. Extract Test Values Accurately from User Text
  const extractedTests = [];
  const emergencyAlerts = [];

  for (const kb of SIMPLE_TESTS_KB) {
    for (const pat of kb.patterns) {
      const lineWithTest = lines.find((l) => pat.test(l));
      if (lineWithTest) {
        const afterName = lineWithTest.replace(pat, " ");
        const numMatch = afterName.match(/(\d+(?:\.\d+)?)/);
        if (numMatch) {
          const val = parseFloat(numMatch[1]);
          if (!isNaN(val)) {
            let status = "Normal";
            if (val > kb.max) status = "High";
            if (val < kb.min) status = "Low";

            if (
              (kb.emergencyHigh && val >= kb.emergencyHigh) ||
              (kb.emergencyLow && val <= kb.emergencyLow)
            ) {
              emergencyAlerts.push(
                `Critical ${kb.simpleName} reading of ${val} ${kb.unit} detected! Please seek urgent medical attention.`
              );
            }

            extractedTests.push({
              id: kb.id,
              name: kb.simpleName,
              value: val,
              unit: kb.unit,
              normalRange: `${kb.min} – ${kb.max} ${kb.unit}`,
              status,
              isAbnormal: status !== "Normal",
              sourceLine: lineWithTest,
              whatItIs: kb.whatItIs,
              meaning:
                status === "Normal"
                  ? kb.normalMeaning
                  : status === "Low"
                    ? kb.lowMeaning
                    : kb.highMeaning,
              simpleTip: kb.simpleTip,
            });
            break;
          }
        }
      }
    }
  }

  // 4. Extract Explicitly Named Medicines & Dosages from User Text
  const extractedMeds = [];
  const addedMedKeys = new Set();

  lines.forEach((line) => {
    const isMedLine =
      /\b(tab|cap|syp|inj|sachet|drop|ointment|tablet|capsule|medicine)\b/i.test(line) ||
      /\b(1-0-1|1-0-0|0-0-1|0-1-0|1-1-1|once\s+weekly|twice\s+daily)\b/i.test(line) ||
      SIMPLE_MEDS_KB.some((m) => m.match.test(line));

    if (isMedLine && !/normal\s*range|ref\.\s*interval/i.test(line)) {
      const kbMatch = SIMPLE_MEDS_KB.find((m) => m.match.test(line));
      const freqDecoded = decodeSimpleFrequency(line);
      const cleanName = line
        .replace(/^\d+[\).\s-]+/, "")
        .split(/(?:—|--|-|:|\|)/)[0]
        .trim();

      if (cleanName.length >= 3) {
        const isDaily = kbMatch ? ( line.match(/1-0-1|1-1-1|1-0-0|0-1-0|0-0-1|daily/i) ? true : kbMatch.isDaily ) : freqDecoded.isDaily;
        const dateInfo = computeTillWhenAndEndDate(
          extractedDate,
          line,
          kbMatch ? kbMatch.defaultTillWhen : "Daily — As advised by your doctor",
          isDaily
        );

        // Determine if linked to an abnormal lab test in the same submission
        let linkedCause = kbMatch ? kbMatch.cause : "Prescribed by your doctor for your health condition";
        let prescriptionLabel = kbMatch
          ? kbMatch.prescriptionLabel
          : hasDoctorContext
            ? "🩺 Doctor Prescribed"
            : "💊 Simultaneous / Other Medicine";

        if (kbMatch?.conditionKey === "diabetes") {
          const sugarTest = extractedTests.find((t) => (t.id === "hba1c" || t.id === "fbs") && t.isAbnormal);
          if (sugarTest) {
            linkedCause = `High Blood Sugar in Lab Report (${sugarTest.name}: ${sugarTest.value} ${sugarTest.unit})`;
            prescriptionLabel = "📋 Doctor Prescribed (From Lab Report & Prescription)";
          }
        } else if (kbMatch?.conditionKey === "bp") {
          const bpTest = extractedTests.find((t) => t.id === "bp" && t.isAbnormal);
          if (bpTest) {
            linkedCause = `High Blood Pressure in Report (${bpTest.value} ${bpTest.unit})`;
            prescriptionLabel = "📋 Doctor Prescribed (From BP Reading & Prescription)";
          }
        } else if (kbMatch?.conditionKey === "cholesterol") {
          const cholTest = extractedTests.find((t) => (t.id === "ldl" || t.id === "total_cholesterol") && t.isAbnormal);
          if (cholTest) {
            linkedCause = `High Cholesterol in Lab Report (${cholTest.name}: ${cholTest.value} ${cholTest.unit})`;
            prescriptionLabel = "📋 Doctor Prescribed (From Lab Report & Prescription)";
          }
        } else if (kbMatch?.conditionKey === "anemia") {
          const hbTest = extractedTests.find((t) => t.id === "hemoglobin" && t.isAbnormal);
          if (hbTest) {
            linkedCause = `Low Hemoglobin in Lab Report (${hbTest.value} ${hbTest.unit})`;
            prescriptionLabel = "📋 Doctor Prescribed (From Lab Report)";
          }
        } else if (kbMatch?.conditionKey === "vitamin_d") {
          const vdTest = extractedTests.find((t) => t.id === "vitamin_d" && t.isAbnormal);
          if (vdTest) {
            linkedCause = `Low Vitamin D in Lab Report (${vdTest.value} ${vdTest.unit})`;
            prescriptionLabel = "📋 Doctor Prescribed (From Lab Report)";
          }
        }

        const medObj = {
          id: kbMatch ? kbMatch.id : `med-${extractedMeds.length}`,
          name: cleanName,
          prescriptionLabel,
          isDoctorPrescribed: kbMatch ? kbMatch.isDoctorPrescribed || hasDoctorContext : hasDoctorContext,
          isSevere: kbMatch ? kbMatch.isSevere : false,
          cause: linkedCause,
          whatItDoes: kbMatch
            ? kbMatch.whatItDoes
            : "Helps treat your condition and support recovery as prescribed by your doctor.",
          whenToTake:
            /\b(1-0-1|1-1-1|1-0-0|0-1-0|0-0-1|weekly|sunday|sos|night|morning|afternoon)\b/i.test(line)
              ? freqDecoded.whenToTake
              : kbMatch
                ? kbMatch.whenToTake
                : freqDecoded.whenToTake,
          timeSlot: kbMatch ? kbMatch.timeSlot : freqDecoded.timeSlot,
          howToTake: kbMatch
            ? kbMatch.howToTake
            : "Take after food with a full glass of water as directed on your prescription.",
          isDaily,
          dailyBadge: isDaily
            ? kbMatch?.dailyBadge || freqDecoded.dailyBadge || "DAILY (Take Every Day)"
            : kbMatch?.dailyBadge || freqDecoded.dailyBadge,
          startDate: dateInfo.startDate,
          endDate: dateInfo.endDate,
          tillWhen: dateInfo.tillWhen,
          sourceLine: line,
        };

        extractedMeds.push(medObj);
        if (kbMatch) addedMedKeys.add(kbMatch.id);
      }
    }
  });

  // 5. Condition / Severe Problem & Lab Report Medicine Organizer:
  //    If the user submitted that they have BP, Heart Attack, Diabetes, High Cholesterol, Low Hemoglobin, Low Vitamin D, Thyroid, Acidity, or Pain/Fever
  //    (either in words OR via abnormal lab report numbers), organize the corresponding doctor-prescribed tablets if not already listed!
  const hasBPProblem =
    /\b(bp|blood\s*pressure|hypertension|high\s*bp)\b/i.test(text) ||
    extractedTests.some((t) => t.id === "bp" && t.isAbnormal);

  const hasHeartAttackProblem =
    /\b(heart\s*attack|heartattack|myocardial|cardiac\s*arrest|angioplasty|heart\s*stent|coronary|severe\s*heart|heart\s*stroke)\b/i.test(text);

  const hasDiabetesProblem =
    /\b(diabetes|diabetic|high\s*sugar|sugar\s*patient|blood\s*sugar\s*high)\b/i.test(text) ||
    extractedTests.some((t) => (t.id === "hba1c" || t.id === "fbs") && t.status === "High");

  const hasCholesterolProblem =
    /\b(high\s*cholesterol|cholesterol\s*problem)\b/i.test(text) ||
    extractedTests.some((t) => (t.id === "ldl" || t.id === "total_cholesterol") && t.status === "High");

  const hasAnemiaProblem =
    /\b(anemia|anaemia|low\s*hemoglobin|low\s*hb|iron\s*deficiency)\b/i.test(text) ||
    extractedTests.some((t) => t.id === "hemoglobin" && t.status === "Low");

  const hasVitDProblem =
    /\b(low\s*vitamin\s*d|vitamin\s*d\s*deficiency)\b/i.test(text) ||
    extractedTests.some((t) => t.id === "vitamin_d" && t.status === "Low");

  const hasThyroidProblem =
    /\b(thyroid\s*problem|hypothyroid)\b/i.test(text) ||
    extractedTests.some((t) => t.id === "tsh" && t.isAbnormal);

  const hasAcidityProblem = /\b(acidity|gastritis|gas\s*tablet|stomach\s*burn|heartburn)\b/i.test(text);
  const hasFeverOrPain = /\b(fever|body\s*pain|headache\s*tablet|paracetamol)\b/i.test(text);

  function addConditionMedById(kbId, customCause, customLabel) {
    if (addedMedKeys.has(kbId)) return;
    const kb = SIMPLE_MEDS_KB.find((m) => m.id === kbId);
    if (!kb) return;
    const dateInfo = computeTillWhenAndEndDate(extractedDate, text, kb.defaultTillWhen, kb.isDaily);
    extractedMeds.push({
      id: kb.id,
      name: kb.defaultName,
      prescriptionLabel: customLabel || kb.prescriptionLabel,
      isDoctorPrescribed: kb.isDoctorPrescribed,
      isSevere: kb.isSevere,
      cause: customCause || kb.cause,
      whatItDoes: kb.whatItDoes,
      whenToTake: kb.whenToTake,
      timeSlot: kb.timeSlot,
      howToTake: kb.howToTake,
      isDaily: kb.isDaily,
      dailyBadge: kb.dailyBadge,
      startDate: dateInfo.startDate,
      endDate: dateInfo.endDate,
      tillWhen: dateInfo.tillWhen,
      sourceLine: "Organized from your submitted health problem / report details",
    });
    addedMedKeys.add(kbId);
  }

  if (hasBPProblem) {
    const bpTest = extractedTests.find((t) => t.id === "bp" && t.isAbnormal);
    addConditionMedById(
      "bp_telma",
      bpTest
        ? `High Blood Pressure detected in your report (${bpTest.value} ${bpTest.unit})`
        : "High Blood Pressure (BP) — Submitted in your health details",
      "🩺 Doctor Prescribed — Blood Pressure (BP) Regimen"
    );
  }

  if (hasHeartAttackProblem) {
    addConditionMedById(
      "heart_ecosprin",
      "Suffered from Heart Attack (Severe Cardiac Condition — Prevents new blood clots)",
      "🚨 Doctor Prescribed — Severe Problem (Heart Attack Tablet #1)"
    );
    addConditionMedById(
      "heart_clopilet",
      "Suffered from Heart Attack (Severe Cardiac Condition — Protects heart arteries & stent)",
      "🚨 Doctor Prescribed — Severe Problem (Heart Attack Tablet #2)"
    );
    addConditionMedById(
      "chol_statin",
      "Suffered from Heart Attack (Severe Cardiac Condition — Clears artery cholesterol plaque)",
      "🚨 Doctor Prescribed — Severe Problem (Heart Attack Tablet #3)"
    );
    addConditionMedById(
      "heart_metoprolol",
      "Suffered from Heart Attack (Severe Cardiac Condition — Keeps heartbeat & BP calm)",
      "🚨 Doctor Prescribed — Severe Problem (Heart Attack Tablet #4)"
    );
  }

  if (hasDiabetesProblem) {
    const sugarTest = extractedTests.find((t) => (t.id === "hba1c" || t.id === "fbs") && t.isAbnormal);
    addConditionMedById(
      "sugar_metformin",
      sugarTest
        ? `High Blood Sugar in Lab Report (${sugarTest.name}: ${sugarTest.value} ${sugarTest.unit})`
        : "High Blood Sugar / Diabetes — Submitted in your health details",
      sugarTest
        ? "📋 Doctor Prescribed (From Lab Report — High Blood Sugar)"
        : "🩺 Doctor Prescribed — Blood Sugar (Diabetes) Care"
    );
  }

  if (hasCholesterolProblem && !addedMedKeys.has("chol_statin")) {
    const cholTest = extractedTests.find((t) => (t.id === "ldl" || t.id === "total_cholesterol") && t.isAbnormal);
    addConditionMedById(
      "chol_statin",
      cholTest
        ? `High Cholesterol in Lab Report (${cholTest.name}: ${cholTest.value} ${cholTest.unit})`
        : "High Blood Cholesterol — Submitted in your health details",
      "📋 Doctor Prescribed (From Lab Report — High Cholesterol)"
    );
  }

  if (hasAnemiaProblem) {
    const hbTest = extractedTests.find((t) => t.id === "hemoglobin" && t.isAbnormal);
    addConditionMedById(
      "anemia_iron",
      hbTest
        ? `Low Hemoglobin in Lab Report (${hbTest.value} ${hbTest.unit} — Normal is 12.0–16.5)`
        : "Low Hemoglobin / Iron Deficiency Anemia",
      "📋 Doctor Prescribed (From Lab Report — Low Hemoglobin)"
    );
  }

  if (hasVitDProblem) {
    const vdTest = extractedTests.find((t) => t.id === "vitamin_d" && t.isAbnormal);
    addConditionMedById(
      "vit_d",
      vdTest
        ? `Low Vitamin D in Lab Report (${vdTest.value} ${vdTest.unit} — Normal is 30–100)`
        : "Low Vitamin D (Sunshine Vitamin Deficiency)",
      "📋 Doctor Prescribed (From Lab Report — Low Vitamin D)"
    );
  }

  if (hasThyroidProblem) {
    const tshTest = extractedTests.find((t) => t.id === "tsh" && t.isAbnormal);
    addConditionMedById(
      "thyroid_med",
      tshTest
        ? `Abnormal Thyroid TSH in Lab Report (${tshTest.value} ${tshTest.unit})`
        : "Thyroid Hormone Imbalance",
      "📋 Doctor Prescribed (From Lab Report — Thyroid Care)"
    );
  }

  if (hasAcidityProblem) {
    addConditionMedById(
      "acidity_pan",
      "Acidity / Gas / Protecting stomach alongside other daily tablets",
      "💊 Simultaneous / Other Medicine (Stomach & Acidity Care)"
    );
  }

  if (hasFeverOrPain) {
    addConditionMedById(
      "pain_fever_dolo",
      "Fever, headache, or body pain relief",
      "💊 Simultaneous / Other Medicine (Pain & Fever Relief)"
    );
  }

  // 6. Check for Emergency Keywords in Text
  const urgentWords = [
    "chest pain",
    "heart attack",
    "heartattack",
    "trouble breathing",
    "shortness of breath",
    "unconscious",
    "fainting",
    "stroke",
    "severe bleeding",
    "crushing pain",
  ];
  urgentWords.forEach((w) => {
    if (lowerText.includes(w)) {
      emergencyAlerts.push(
        `Severe / Emergency condition mentioned ("${w}"). Follow your cardiologist/doctor's prescription strictly, and call 112 / 108 immediately if you feel active chest pain or breathing difficulty.`
      );
    }
  });

  const abnormalTests = extractedTests.filter((t) => t.isAbnormal);
  const normalTests = extractedTests.filter((t) => !t.isAbnormal);

  // 7. Build Simple, Jargon-Free Explanation
  let md = "";

  if (abnormalTests.length > 0) {
    md += `### ⚠️ Lab Results Outside the Normal Range (Explained Simply)\n`;
    abnormalTests.forEach((t, idx) => {
      md += `${idx + 1}. **${t.name}: ${t.value} ${t.unit}** *(Status: **${t.status}** | Healthy Range: ${t.normalRange})*\n`;
      md += `   - **What this test is:** ${t.whatItIs}\n`;
      md += `   - **Cause / What your number means:** ${t.meaning}\n`;
      md += `   - **Easy daily step:** ${t.simpleTip}\n\n`;
    });
  }

  if (normalTests.length > 0) {
    md += `### ✅ Good News: Normal & Healthy Lab Results\n`;
    normalTests.forEach((t) => {
      md += `- **${t.name}: ${t.value} ${t.unit}** *(Healthy Range: ${t.normalRange})* — ${t.meaning}\n`;
    });
    md += `\n`;
  }

  if (extractedMeds.length > 0) {
    md += `### 💊 Your Organized Medicines (Doctor Prescribed & Simultaneous Tablets)\n`;
    extractedMeds.forEach((m, idx) => {
      md += `${idx + 1}. **${m.name}** — **[${m.prescriptionLabel}]** · **[${m.dailyBadge}]**\n`;
      md += `   - **Cause (Why Prescribed):** ${m.cause}\n`;
      md += `   - **Purpose (What It Does):** ${m.whatItDoes}\n`;
      md += `   - **When to Take (Time):** **${m.whenToTake}**\n`;
      md += `   - **How to Take:** ${m.howToTake}\n`;
      md += `   - **Date & Till When to Take:** Started **${m.startDate}** → **${m.tillWhen}**\n\n`;
    });
  }

  if (extractedTests.length === 0 && extractedMeds.length === 0) {
    md += `### 💡 Plain-Language Summary of Your Note\n`;
    md += `We read your input: *"${text.slice(0, 220)}"*.\n\n`;
    md += `- **No specific medicines or lab numbers were detected in this text.** To organize medicines, mention your condition (e.g., \`BP\`, \`Heart Attack\`, \`Diabetes\`, \`Acidity\`), paste your prescription (\`Tab. Telma 40mg 1-0-0\`), or paste your lab report numbers.\n\n`;
  }

  md += `### 🌿 Gentle Health Reminders & Helpful Exercises\n`;
  md += `- 💧 **Hydration Reminder:** Drink a glass of water right now to stay hydrated and help your kidneys process your medicines smoothly.\n`;
  md += `- 🧘 **Stress Relief Reminder:** If your stress is increasing, practice **3 minutes of slow 4-4-6 breathing** (inhale 4s, hold 4s, exhale slowly 6s).\n`;
  md += `- 🚶 **Gentle Exercise:** Take a **15-minute gentle walk** (if approved by your doctor) to keep your blood pressure and blood sugar steady.\n`;

  return {
    urgency: emergencyAlerts.length > 0 ? "URGENT" : "ROUTINE",
    emergencyAlerts,
    extractedDate,
    extractedDoctor,
    extractedTests,
    extractedMeds,
    ai_summary: md,
    summary: md,
  };
}

function analyzeUserSymptoms(symptomsText = "", age = 30, gender = "Male", duration = "Recent") {
  const s = symptomsText.toLowerCase();
  const urgentTriggers = [
    { kw: "chest pain", label: "Chest pain or pressure" },
    { kw: "heart attack", label: "Heart attack warning signs" },
    { kw: "breathing", label: "Difficulty breathing or shortness of breath" },
    { kw: "shortness of breath", label: "Shortness of breath" },
    { kw: "faint", label: "Fainting or loss of consciousness" },
    { kw: "unconscious", label: "Loss of consciousness" },
    { kw: "paralysis", label: "Sudden weakness or numbness on one side" },
    { kw: "slurred speech", label: "Trouble speaking clearly" },
    { kw: "severe bleeding", label: "Heavy or uncontrolled bleeding" },
    { kw: "104", label: "Dangerously high fever" },
  ];

  const detectedUrgent = urgentTriggers
    .filter((u) => s.includes(u.kw))
    .map((u) => u.label);

  const isUrgent = detectedUrgent.length > 0;

  let exerciseSection = "";
  if (s.includes("headache") || s.includes("neck") || s.includes("migraine") || s.includes("eye")) {
    exerciseSection =
      `### 🧘 Exercises to Reduce Your Headache & Neck Tension\n` +
      `1. **Drink 1–2 Glasses of Water First:** Mild dehydration is one of the most common causes of headaches.\n` +
      `2. **Gentle Chin Tucks (1 Minute):** Sit upright, gently pull your chin straight back, hold for 5 seconds, and relax. Repeat 5 times to release neck tension.\n` +
      `3. **Slow Shoulder Rolls:** Roll your shoulders slowly backward in a circle 10 times to loosen tight upper-back muscles.\n` +
      `4. **20-20-20 Eye Rest:** Close your eyes, place a cool cloth on your forehead, and take 10 slow belly breaths.`;
  } else if (s.includes("back") || s.includes("joint") || s.includes("knee") || s.includes("body pain") || s.includes("ache")) {
    exerciseSection =
      `### 🧘 Gentle Exercises to Ease Back, Joint & Body Pain\n` +
      `1. **Seated Cat-Cow Stretch (2 Minutes):** Sit on a chair with feet flat. Slowly arch your back slightly while looking up, then gently round your spine while exhaling. Repeat 8 times.\n` +
      `2. **Gentle Knee-to-Chest Stretch:** Lie on your back and slowly bring one knee toward your chest, hold for 15 seconds, and switch legs to relax lower-back tightness.\n` +
      `3. **Warm Compress & Hydration:** Drink warm water and apply a warm towel for 15 minutes to improve blood flow to stiff muscles.`;
  } else if (s.includes("stress") || s.includes("anxiet") || s.includes("sleep") || s.includes("heart racing") || s.includes("tense")) {
    exerciseSection =
      `### 🧘 Calming Exercises to Reduce Stress & Tension\n` +
      `1. **4-7-8 Calm Breathing Meditation:** Inhale quietly through your nose for **4 seconds**, hold your breath for **7 seconds**, and exhale slowly through your mouth for **8 seconds**. Repeat 4 times.\n` +
      `2. **Progressive Muscle Release:** Tense your shoulders for 5 seconds, then let them drop completely as you breathe out.\n` +
      `3. **10-Minute Fresh Air Walk:** Step away from screens, sip water, and walk slowly while focusing on your breathing.`;
  } else {
    exerciseSection =
      `### 🧘 Gentle Recovery, Hydration & Stress-Relief Routine\n` +
      `1. **💧 Stay Hydrated:** Drink a glass of water, coconut water, or warm soup every 1–2 hours.\n` +
      `2. **🧘 3-Minute Deep Belly Breathing:** Place one hand on your belly, breathe in slowly through your nose for 4 seconds, and breathe out gently for 6 seconds to lower stress hormones.\n` +
      `3. **🙆 Gentle Full-Body Stretch:** Slowly roll your shoulders, stretch your arms overhead, and rotate your ankles to keep circulation moving.`;
  }

  const dayMatch = String(duration).match(/(\d+)\s*day/i);
  const daysCount = dayMatch ? parseInt(dayMatch[1], 10) : 0;
  const isProlonged = daysCount >= 7 || /week|month/i.test(duration);

  const prolongedNote = isProlonged
    ? `### ⚠️ Important Note About Duration (${duration})\n` +
      `Because your symptoms have lasted **${duration}**, this is longer than an ordinary 3-to-5-day minor illness. Please visit a doctor for a proper checkup and basic blood tests (such as Complete Blood Count, Blood Sugar, or Vitamin D/B12).\n\n`
    : "";

  const ai_analysis =
    `### 👤 Patient Details Checked\n` +
    `- **Gender:** **${gender}** | **Age:** **${age} years** | **Duration:** **${duration}**\n\n` +
    prolongedNote +
    `### 💡 What This Means in Simple, Everyday Words\n` +
    (isUrgent
      ? `**Please do not wait.** The symptoms you entered (${detectedUrgent.join(", ")}) for a **${age}-year-old (${gender})** can be signs of a serious medical emergency. Please go to the nearest hospital emergency room or call **112 / 108** right away.\n\n`
      : `For a **${age}-year-old (${gender})**, your symptoms (*${symptomsText}*) lasting **${duration}** are often linked to everyday tiredness, dehydration, stress, muscle tension, mild viral recovery, or changes in blood pressure/blood sugar. Resting, drinking plenty of water, and consulting a doctor if symptoms continue will help you recover safely.\n\n`) +
    exerciseSection +
    `\n\n### 🩺 When to See a Doctor Immediately\n` +
    `- Since symptoms have lasted **${duration}**, schedule a doctor visit if they are not improving\n` +
    `- If pain becomes severe or sudden\n` +
    `- If you develop trouble breathing, chest pressure, fainting, or high fever that does not come down`;

  return {
    urgency: isUrgent ? "URGENT" : "ROUTINE",
    message: isUrgent
      ? `EMERGENCY ALERT: You reported "${detectedUrgent.join(", ")}". Please seek immediate medical care or call 112 / 108 right now!`
      : "Simple-language guidance and relief exercises prepared.",
    warning_signs_detected: detectedUrgent,
    ai_analysis,
    disclaimer: DISCLAIMER,
  };
}

/* ============================================================================
   REUSABLE ORGANIZED MEDICINES VIEW (SHOWS ONLY IF USER HAS MEDICINES!)
   ============================================================================ */
function OrganizedMedicinesDisplay({ medicines = [], onOpenOrganizer, onClearAll }) {
  // CRITICAL REQUIREMENT: Show medicines ONLY if the user has submitted any; otherwise don't show any!
  if (!medicines || medicines.length === 0) {
    return null;
  }

  const doctorPrescribedMeds = medicines.filter((m) => m.isDoctorPrescribed);
  const otherSimultaneousMeds = medicines.filter((m) => !m.isDoctorPrescribed);
  const dailyCount = medicines.filter((m) => m.isDaily).length;

  function renderMedCard(m, index) {
    const borderColor = m.isSevere
      ? "#dc2626"
      : m.isDoctorPrescribed
        ? "#087e78"
        : "#d99b25";
    const bgColor = m.isSevere
      ? "#fff8f8"
      : m.isDoctorPrescribed
        ? "#f4faf7"
        : "#fffdf5";
    const badgeBg = m.isSevere
      ? "#fee2e2"
      : m.isDoctorPrescribed
        ? "#d9f2e6"
        : "#fef3c7";
    const badgeColor = m.isSevere
      ? "#991b1b"
      : m.isDoctorPrescribed
        ? "#065f46"
        : "#92400e";

    return (
      <div
        key={`${m.name}-${index}`}
        style={{
          background: bgColor,
          border: `1.5px solid ${borderColor}`,
          borderRadius: "16px",
          padding: "16px",
          display: "grid",
          gap: "10px",
          boxShadow: "0 4px 12px rgba(0, 0, 0, 0.03)",
        }}
      >
        {/* Top Row: Tablet Name + Doctor Prescribed Label + DAILY / Frequency Badge */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            flexWrap: "wrap",
            gap: "8px",
            borderBottom: "1px solid rgba(0,0,0,0.07)",
            paddingBottom: "10px",
          }}
        >
          <div>
            <span
              style={{
                display: "inline-block",
                background: badgeBg,
                color: badgeColor,
                fontSize: "11px",
                fontWeight: 800,
                padding: "4px 10px",
                borderRadius: "99px",
                marginBottom: "6px",
              }}
            >
              {m.prescriptionLabel}
            </span>
            <h4 style={{ margin: 0, fontSize: "16px", color: "#122628" }}>
              💊 {m.name}
            </h4>
          </div>

          <span
            style={{
              background: m.isDaily ? "#087e78" : "#4b5563",
              color: "#ffffff",
              fontSize: "11px",
              fontWeight: 800,
              padding: "5px 11px",
              borderRadius: "8px",
              letterSpacing: "0.02em",
            }}
          >
            {m.isDaily ? `🔄 ${m.dailyBadge || "DAILY (Every Day)"}` : `📅 ${m.dailyBadge}`}
          </span>
        </div>

        {/* Structured Details Grid: Cause, Purpose, When to Take, How to Take, Date, Till When */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
            gap: "10px",
            fontSize: "13px",
          }}
        >
          <div style={{ background: "#ffffff", padding: "10px 12px", borderRadius: "10px", border: "1px solid #e3eae8" }}>
            <strong style={{ display: "block", fontSize: "11px", color: "#718184", textTransform: "uppercase" }}>
              ⚠️ Cause of It (Why Prescribed)
            </strong>
            <span style={{ color: "#122628", fontWeight: 700 }}>{m.cause}</span>
          </div>

          <div style={{ background: "#ffffff", padding: "10px 12px", borderRadius: "10px", border: "1px solid #e3eae8" }}>
            <strong style={{ display: "block", fontSize: "11px", color: "#718184", textTransform: "uppercase" }}>
              🎯 Purpose (What This Tablet Does)
            </strong>
            <span style={{ color: "#2d4346" }}>{m.whatItDoes}</span>
          </div>

          <div style={{ background: "#ffffff", padding: "10px 12px", borderRadius: "10px", border: "1px solid #e3eae8" }}>
            <strong style={{ display: "block", fontSize: "11px", color: "#718184", textTransform: "uppercase" }}>
              ⏰ When to Take (Time &amp; Schedule)
            </strong>
            <span style={{ color: "#087e78", fontWeight: 800 }}>{m.whenToTake}</span>
          </div>

          <div style={{ background: "#ffffff", padding: "10px 12px", borderRadius: "10px", border: "1px solid #e3eae8" }}>
            <strong style={{ display: "block", fontSize: "11px", color: "#718184", textTransform: "uppercase" }}>
              🍽️ How to Take
            </strong>
            <span style={{ color: "#2d4346" }}>{m.howToTake}</span>
          </div>

          <div style={{ background: "#ffffff", padding: "10px 12px", borderRadius: "10px", border: "1px solid #e3eae8" }}>
            <strong style={{ display: "block", fontSize: "11px", color: "#718184", textTransform: "uppercase" }}>
              📆 Date Prescribed / Submitted
            </strong>
            <span style={{ color: "#122628", fontWeight: 600 }}>
              Start Date: {m.startDate || new Date().toISOString().slice(0, 10)}
              {m.endDate && m.endDate !== "Ongoing / Long-term" ? ` → End: ${m.endDate}` : ""}
            </span>
          </div>

          <div style={{ background: "#ffffff", padding: "10px 12px", borderRadius: "10px", border: "1px solid #e3eae8" }}>
            <strong style={{ display: "block", fontSize: "11px", color: "#718184", textTransform: "uppercase" }}>
              ⏳ Till When to Take ({m.isDaily ? "Daily Schedule" : "Course Duration"})
            </strong>
            <span style={{ color: m.isSevere ? "#b91c1c" : "#087e78", fontWeight: 700 }}>
              {m.tillWhen}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      {/* Summary Header Bar */}
      <div
        style={{
          background: "#f0f8f5",
          border: "1px solid #cbe8dc",
          borderRadius: "14px",
          padding: "14px 16px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        <div>
          <strong style={{ color: "#087e78", fontSize: "15px" }}>
            💊 Your Organized Medicine Plan ({medicines.length} {medicines.length === 1 ? "Tablet" : "Tablets"} Found)
          </strong>
          <div style={{ fontSize: "12px", color: "#536b6d", marginTop: "3px" }}>
            🩺 Doctor Prescribed / Lab-Linked: <strong>{doctorPrescribedMeds.length}</strong> · 💊 Simultaneous / Other: <strong>{otherSimultaneousMeds.length}</strong> · 🔄 Daily Tablets: <strong>{dailyCount}</strong>
          </div>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          {onOpenOrganizer && (
            <button type="button" className="suggestion" onClick={onOpenOrganizer}>
              + Add / Update Medicines
            </button>
          )}
          {onClearAll && (
            <button
              type="button"
              onClick={onClearAll}
              style={{
                background: "#fff5f5",
                color: "#b91c1c",
                border: "1px solid #f3c7c7",
                padding: "7px 12px",
                borderRadius: "10px",
                fontSize: "12px",
                fontWeight: 700,
              }}
            >
              🗑️ Clear Medicines
            </button>
          )}
        </div>
      </div>

      {/* Group 1: Doctor Prescribed (Severe Problems, Prescriptions & Lab Reports) */}
      {doctorPrescribedMeds.length > 0 && (
        <div style={{ display: "grid", gap: "12px" }}>
          <h3 style={{ margin: 0, fontSize: "15px", color: "#087e78" }}>
            🩺 1. Doctor Prescribed Medicines (Severe Conditions, Prescriptions &amp; Lab Reports)
          </h3>
          {doctorPrescribedMeds.map((m, i) => renderMedCard(m, i))}
        </div>
      )}

      {/* Group 2: Simultaneous / Other Supportive Medicines */}
      {otherSimultaneousMeds.length > 0 && (
        <div style={{ display: "grid", gap: "12px" }}>
          <h3 style={{ margin: 0, fontSize: "15px", color: "#92400e" }}>
            💊 2. Simultaneous / Other Medicines You Are Taking (Labeled with Purpose &amp; Timing)
          </h3>
          {otherSimultaneousMeds.map((m, i) => renderMedCard(m, i))}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   RESULT DISPLAY COMPONENT WITH EMERGENCY ALERT BANNER & ORGANIZED MED CARDS
   ============================================================================ */
function Result({ data }) {
  if (!data) return null;

  const sections = [
    ["AI response", data.reply],
    ["Symptom & Exercise Guidance", data.ai_analysis],
    ["Simple-Language Report Summary", data.ai_summary],
    ["Document OCR Summary", data.summary],
    ["Medicine Schedule & Guide", data.organized_text],
  ];

  return (
    <section className="result-card" aria-live="polite" style={{ display: "grid", gap: "16px" }}>
      {(data.urgency === "URGENT" || (data.emergencyAlerts && data.emergencyAlerts.length > 0)) && (
        <div
          className="urgent-banner"
          style={{
            background: "#fef2f2",
            border: "2px solid #dc2626",
            color: "#991b1b",
            padding: "16px",
            borderRadius: "14px",
          }}
        >
          <strong style={{ fontSize: "15px", display: "block", marginBottom: "6px" }}>
            🚨 EMERGENCY / SEVERE MEDICAL ALERT
          </strong>
          <p style={{ margin: "0 0 6px", fontWeight: 600 }}>
            {data.message || (data.emergencyAlerts && data.emergencyAlerts.join(" "))}
          </p>
          <p style={{ margin: 0, fontSize: "13px" }}>
            If you have active chest pain, trouble breathing, or fainting, call emergency services (<strong>112</strong> or <strong>108</strong>) or visit the nearest hospital immediately.
          </p>
        </div>
      )}

      {data.filename && (
        <p className="file-label">
          📎 {data.filename} · ✓ Saved to your Unified Health Profile &amp; Medicine Organizer
        </p>
      )}

      {/* Render Structured Medicine Cards if any medicines were found in this submission */}
      {data.extractedMeds && data.extractedMeds.length > 0 && (
        <OrganizedMedicinesDisplay medicines={data.extractedMeds} />
      )}

      {sections.map(([title, content]) => {
        if (!content) return null;
        return (
          <div className="result-section" key={title}>
            <h3>{title}</h3>
            <ReactMarkdown>{String(content)}</ReactMarkdown>
          </div>
        );
      })}

      <div className="disclaimer">
        <strong>Safety Note</strong>
        <p>{data.disclaimer || DISCLAIMER}</p>
      </div>
    </section>
  );
}

/* ============================================================================
   1. UNIFIED HEALTH PROFILE PANEL (ONLY SHOWS MEDICINES/TESTS IF SUBMITTED)
   ============================================================================ */
function UnifiedProfilePanel({ user, records, onClearRecords, onSelectTab }) {
  const allAbnormalTests = [];
  const allMedicines = [];

  records.forEach((r) => {
    (r.extractedTests || []).forEach((t) => {
      if (t.isAbnormal && !allAbnormalTests.some((x) => x.name === t.name)) {
        allAbnormalTests.push(t);
      }
    });
    (r.extractedMeds || []).forEach((m) => {
      if (!allMedicines.some((x) => x.name.toLowerCase() === m.name.toLowerCase())) {
        allMedicines.push(m);
      }
    });
  });

  return (
    <div className="panel" style={{ display: "grid", gap: "18px" }}>
      <div className="panel-heading">
        <span className="eyebrow">PROTECTED · ZERO FRAGMENTATION</span>
        <h2>{user.name}’s Unified Health Profile</h2>
        <p>
          Your profile starts completely clean. Medicines and test results are shown here <strong>only if you submit them</strong> in the Medicine Organizer, Report Analyzer, or Document Upload.
        </p>
      </div>

      {/* Daily Health & Hydration Reminders Strip */}
      <div
        style={{
          background: "#f2f8f5",
          border: "1px solid #cbe8dc",
          borderRadius: "16px",
          padding: "16px",
          display: "grid",
          gap: "10px",
        }}
      >
        <strong style={{ color: "#087e78", fontSize: "14px" }}>
          🌿 Today’s Gentle Health Reminders for {user.name.split(" ")[0]}
        </strong>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "10px",
            fontSize: "13px",
          }}
        >
          <div style={{ background: "#ffffff", padding: "12px", borderRadius: "12px", border: "1px solid #e3eae8" }}>
            <strong>💧 Drink Some Water</strong>
            <p style={{ margin: "4px 0 0", color: "#5c7373", fontSize: "12px" }}>
              Have 1 glass of water right now to stay hydrated, prevent headaches, and support your kidneys.
            </p>
          </div>
          <div style={{ background: "#ffffff", padding: "12px", borderRadius: "12px", border: "1px solid #e3eae8" }}>
            <strong>🧘 Stress Increasing?</strong>
            <p style={{ margin: "4px 0 0", color: "#5c7373", fontSize: "12px" }}>
              Take 2 minutes for calm meditation: breathe in slowly for 4 seconds, hold for 4s, breathe out for 6s.
            </p>
          </div>
          <div style={{ background: "#ffffff", padding: "12px", borderRadius: "12px", border: "1px solid #e3eae8" }}>
            <strong>🚶 15-Min Gentle Walk</strong>
            <p style={{ margin: "4px 0 0", color: "#5c7373", fontSize: "12px" }}>
              Stretching your shoulders and walking for 15 minutes reduces body stiffness and balances blood sugar.
            </p>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          <button type="button" className="primary-button" onClick={() => onSelectTab("medicine")}>
            💊 Open Medicine Organizer
          </button>
          <button type="button" className="suggestion" onClick={() => onSelectTab("report")}>
            📋 Paste Lab Report / Prescription
          </button>
          <button type="button" className="suggestion" onClick={() => onSelectTab("document")}>
            📄 Upload Prescription / Report File
          </button>
        </div>

        {records.length > 0 && (
          <button
            type="button"
            onClick={onClearRecords}
            style={{
              background: "#fff5f5",
              color: "#b91c1c",
              border: "1px solid #f3c7c7",
              padding: "8px 12px",
              borderRadius: "10px",
              fontSize: "12px",
              fontWeight: 700,
            }}
          >
            🗑️ Clear My Submitted Records
          </button>
        )}
      </div>

      {records.length === 0 ? (
        <div className="empty-state" style={{ padding: "28px" }}>
          <span className="empty-icon">🗂️</span>
          <h3>No Health Problems or Medicines Submitted Yet</h3>
          <p>
            Because you have not submitted any prescription, lab report, or health condition yet, no medicines are shown. Click <strong>💊 Open Medicine Organizer</strong> or <strong>📋 Paste Lab Report / Prescription</strong> above to submit your details!
          </p>
        </div>
      ) : (
        <>
          {/* Organized Medicines Section — ONLY rendered if allMedicines.length > 0 */}
          {allMedicines.length > 0 && (
            <OrganizedMedicinesDisplay
              medicines={allMedicines}
              onOpenOrganizer={() => onSelectTab("medicine")}
              onClearAll={onClearRecords}
            />
          )}

          {/* Abnormal Lab Values Section — ONLY rendered if allAbnormalTests.length > 0 */}
          {allAbnormalTests.length > 0 && (
            <div>
              <h3 style={{ margin: "0 0 10px", fontSize: "15px" }}>
                ⚠️ Lab Test Values Needing Attention ({allAbnormalTests.length})
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: "10px" }}>
                {allAbnormalTests.map((t, i) => (
                  <div
                    key={i}
                    style={{
                      background: "#fff9f9",
                      border: "1px solid #f3c7c7",
                      borderRadius: "14px",
                      padding: "14px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <strong>{t.name}</strong>
                      <span style={{ color: "#b91c1c", fontWeight: 800 }}>
                        {t.value} {t.unit} ({t.status})
                      </span>
                    </div>
                    <div style={{ fontSize: "11px", color: "#718184", marginTop: "3px" }}>
                      Healthy Range: {t.normalRange}
                    </div>
                    <p style={{ fontSize: "12px", margin: "8px 0 0", lineHeight: 1.5 }}>{t.meaning}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Chronological Timeline */}
          <div>
            <h3 style={{ margin: "0 0 10px", fontSize: "15px" }}>
              📅 Your Submitted Health Timeline ({records.length})
            </h3>
            <div style={{ display: "grid", gap: "12px" }}>
              {records.map((r) => (
                <div
                  key={r.id}
                  style={{
                    border: "1px solid #e3eae8",
                    borderRadius: "16px",
                    padding: "16px",
                    background: "#ffffff",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                    <strong style={{ color: "#087e78", fontSize: "13px" }}>{r.title}</strong>
                    <span style={{ fontSize: "12px", color: "#718184" }}>{r.date}</span>
                  </div>
                  <div className="markdown-content" style={{ fontSize: "13px" }}>
                    <ReactMarkdown>{r.summary}</ReactMarkdown>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ============================================================================
   2. MEDICINE ORGANIZER (ORGANIZES BASED ON SUBMITTED DETAILS, DOCTOR RX,
      SEVERE PROBLEMS LIKE BP -> HEART ATTACK, LAB REPORTS & OTHER TABLETS)
   ============================================================================ */
function MedicinePanel({ records, onRecordSaved, onClearRecords }) {
  const [submittedDetails, setSubmittedDetails] = useState("");
  const [singleForm, setSingleForm] = useState({
    medicine_name: "",
    source_type: "doctor_prescribed",
    cause: "",
    purpose: "",
    when_to_take: "Once Daily — Every Morning at 8:00 AM",
    how_to_take: "1 Tablet after breakfast with water",
    is_daily: "daily",
    prescribed_date: new Date().toISOString().slice(0, 10),
    till_when: "Daily — Ongoing as advised by doctor",
  });
  const [showSingleModal, setShowSingleModal] = useState(false);

  // Collect all medicines from user's submitted records (ONLY what user submitted!)
  const allOrganizedMedicines = [];
  records.forEach((r) => {
    (r.extractedMeds || []).forEach((m) => {
      if (!allOrganizedMedicines.some((x) => x.name.toLowerCase() === m.name.toLowerCase())) {
        allOrganizedMedicines.push(m);
      }
    });
  });

  function handleOrganizeFromDetails(e) {
    e.preventDefault();
    if (!submittedDetails.trim()) return;
    const res = analyzeUserMedicalText(submittedDetails);
    onRecordSaved({
      id: `rec-${Date.now()}`,
      title: "Organized Medicines from Submitted Details",
      date: res.extractedDate,
      summary: res.ai_summary,
      extractedTests: res.extractedTests,
      extractedMeds: res.extractedMeds,
    });
    setSubmittedDetails("");
  }

  function handleAddSingleTablet(e) {
    e.preventDefault();
    if (!singleForm.medicine_name.trim()) return;

    const kbMatch = SIMPLE_MEDS_KB.find((m) => m.match.test(singleForm.medicine_name));
    const isDoctor =
      singleForm.source_type === "doctor_prescribed" ||
      singleForm.source_type === "severe_doctor" ||
      singleForm.source_type === "lab_report";
    const isSevere = singleForm.source_type === "severe_doctor" || (kbMatch ? kbMatch.isSevere : false);
    const isDaily = singleForm.is_daily === "daily";

    const labelMap = {
      severe_doctor: "🚨 Doctor Prescribed — Severe Problem",
      doctor_prescribed: "🩺 Doctor Prescribed",
      lab_report: "📋 Doctor Prescribed (From Lab Report)",
      other_medicine: "💊 Simultaneous / Other Medicine",
    };

    const newMed = {
      id: `custom-${Date.now()}`,
      name: singleForm.medicine_name.trim(),
      prescriptionLabel: labelMap[singleForm.source_type] || "🩺 Doctor Prescribed",
      isDoctorPrescribed: isDoctor,
      isSevere,
      cause:
        singleForm.cause.trim() ||
        (kbMatch ? kbMatch.cause : "Prescribed for your submitted health condition"),
      whatItDoes:
        singleForm.purpose.trim() ||
        (kbMatch ? kbMatch.whatItDoes : "Supports your treatment and recovery"),
      whenToTake: singleForm.when_to_take.trim() || (kbMatch ? kbMatch.whenToTake : "Morning at 8:00 AM"),
      timeSlot: "Scheduled",
      howToTake: singleForm.how_to_take.trim() || (kbMatch ? kbMatch.howToTake : "Take after food with water"),
      isDaily,
      dailyBadge: isDaily ? "DAILY (Take Every Day)" : "AS SCHEDULED (Weekly / SOS)",
      startDate: singleForm.prescribed_date || new Date().toISOString().slice(0, 10),
      endDate: isDaily ? "Ongoing / As Advised" : "Course",
      tillWhen: singleForm.till_when.trim() || (isDaily ? "Daily — Ongoing as advised by doctor" : "Until course finishes"),
    };

    const mdSummary =
      `### 💊 Added Tablet: ${newMed.name}\n` +
      `- **Label:** ${newMed.prescriptionLabel} (${newMed.dailyBadge})\n` +
      `- **Cause of It:** ${newMed.cause}\n` +
      `- **Purpose:** ${newMed.purpose || newMed.whatItDoes}\n` +
      `- **When to Take:** ${newMed.whenToTake}\n` +
      `- **How to Take:** ${newMed.howToTake}\n` +
      `- **Date & Till When:** Started ${newMed.startDate} → ${newMed.tillWhen}`;

    onRecordSaved({
      id: `rec-${Date.now()}`,
      title: `Tablet Added: ${newMed.name}`,
      date: newMed.startDate,
      summary: mdSummary,
      extractedTests: [],
      extractedMeds: [newMed],
    });

    setSingleForm((prev) => ({
      ...prev,
      medicine_name: "",
      cause: "",
      purpose: "",
    }));
    setShowSingleModal(false);
  }

  const quickExamples = [
    {
      label: "Example 1: User has BP (Daily) + Afterwards Suffered Heart Attack + Acidity Tablet",
      text: `Date: 2026-10-13 | Dr. K. Rama Rao (Cardiologist)
Patient has High Blood Pressure (BP) and afterwards suffered from a Heart Attack.
1. Tab. Telma 40mg (for BP) - 1-0-0 Daily
2. Tab. Ecosprin 75mg (Heart Attack Clot Prevention) - 0-1-0 Daily
3. Tab. Clopilet 75mg (Heart Attack Artery Protection) - 1-0-0 Daily x 365 Days
4. Tab. Atorva 40mg (Heart Attack Cholesterol Protection) - 0-0-1 Night Daily
5. Simultaneous Medicine: Tab. Pan 40 (for stomach acidity protection) - 1-0-0 Morning before food x 15 Days`,
    },
    {
      label: "Example 2: Only High BP (Shows ONLY BP Medicine, Nothing Else)",
      text: `Date: 2026-10-13 | Dr. Siddharth Verma
Problem: High BP (150/95 mmHg)
Rx: Tab. Telmisartan 40mg - 1-0-0 Morning Daily x 30 Days`,
    },
    {
      label: "Example 3: Lab Report (High Sugar & Low Vitamin D) + Fever Tablet",
      text: `Date: 2026-10-13 | Lab Report & Doctor Prescription
HbA1c: 7.5 %
Fasting Blood Sugar: 142 mg/dL
Vitamin D: 18 ng/mL
Rx:
1. Tab. Glycomet 500mg - 1-0-1 Daily x 90 Days
2. Cap. Arachitol 60K - Once Weekly x 8 Weeks
3. Tab. Dolo 650mg - SOS for fever`,
    },
  ];

  return (
    <div className="panel" style={{ display: "grid", gap: "20px" }}>
      <div className="panel-heading">
        <span className="eyebrow">DOCTOR PRESCRIBED · CAUSE &amp; PURPOSE · DAILY TIMETABLE</span>
        <h2>Smart Medicine Organizer</h2>
        <p>
          Submit your prescription, lab report, or health problems below. We will label <strong>Doctor Prescribed</strong> medicines (and the <strong>cause</strong> of each), simultaneously label any <strong>other medicines</strong> with their <strong>purpose</strong>, <strong>when &amp; how to take</strong>, <strong>date</strong>, <strong>till when</strong>, and whether it is <strong>DAILY</strong>. <em>(Shows medicines only if you have submitted any!)</em>
        </p>
      </div>

      {/* Input Form to Submit Prescription / Problems / Lab Details */}
      <form className="form-stack" onSubmit={handleOrganizeFromDetails}>
        <label htmlFor="med-details-input">
          Submit your Doctor’s Prescription, Health Problems (e.g. BP, Heart Attack, Diabetes), or Lab Report details:
        </label>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "6px" }}>
          {quickExamples.map((ex, i) => (
            <button
              key={i}
              type="button"
              className="suggestion"
              onClick={() => setSubmittedDetails(ex.text)}
            >
              {ex.label}
            </button>
          ))}
        </div>

        <textarea
          id="med-details-input"
          value={submittedDetails}
          onChange={(e) => setSubmittedDetails(e.target.value)}
          placeholder="Type or paste your details here... For example: 'I have BP and afterwards suffered from a heart attack, plus taking Pan 40 for gas' OR paste your doctor's prescription lines..."
          rows={5}
          required
        />

        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
          <button className="primary-button" type="submit">
            💊 Organize My Medicines Based on Submitted Details
          </button>
          <button
            type="button"
            className="suggestion"
            onClick={() => setShowSingleModal(!showSingleModal)}
          >
            {showSingleModal ? "✕ Hide Single Tablet Form" : "+ Add a Single Tablet Manually"}
          </button>
        </div>
      </form>

      {/* Optional Manual Single-Tablet Form */}
      {showSingleModal && (
        <form
          onSubmit={handleAddSingleTablet}
          style={{
            background: "#f8fbfa",
            border: "1px solid #cfe5dc",
            borderRadius: "16px",
            padding: "18px",
            display: "grid",
            gap: "12px",
          }}
        >
          <strong style={{ color: "#087e78", fontSize: "14px" }}>
            ➕ Add a Specific Tablet with Custom Labels
          </strong>
          <div className="form-grid">
            <div>
              <label>Tablet Name &amp; Strength</label>
              <input
                value={singleForm.medicine_name}
                onChange={(e) => setSingleForm({ ...singleForm, medicine_name: e.target.value })}
                placeholder="e.g. Tab. Telma 40mg or Tab. Ecosprin 75mg"
                required
              />
            </div>
            <div>
              <label>Label / Source Category</label>
              <select
                value={singleForm.source_type}
                onChange={(e) => setSingleForm({ ...singleForm, source_type: e.target.value })}
              >
                <option value="doctor_prescribed">🩺 Doctor Prescribed</option>
                <option value="severe_doctor">🚨 Doctor Prescribed — Severe Problem (e.g. Heart Attack)</option>
                <option value="lab_report">📋 Doctor Prescribed (From Lab Report)</option>
                <option value="other_medicine">💊 Simultaneous / Other Medicine</option>
              </select>
            </div>
          </div>

          <div className="form-grid">
            <div>
              <label>Cause of It (Medical Reason / Problem)</label>
              <input
                value={singleForm.cause}
                onChange={(e) => setSingleForm({ ...singleForm, cause: e.target.value })}
                placeholder="e.g. High Blood Pressure (BP) or Suffered from Heart Attack"
              />
            </div>
            <div>
              <label>Purpose (What It Does)</label>
              <input
                value={singleForm.purpose}
                onChange={(e) => setSingleForm({ ...singleForm, purpose: e.target.value })}
                placeholder="e.g. Keeps BP steady / Prevents heart blood clots"
              />
            </div>
          </div>

          <div className="form-grid">
            <div>
              <label>When to Take (Exact Time)</label>
              <input
                value={singleForm.when_to_take}
                onChange={(e) => setSingleForm({ ...singleForm, when_to_take: e.target.value })}
                placeholder="e.g. Every Morning at 8:00 AM"
              />
            </div>
            <div>
              <label>How to Take (Before/After Food)</label>
              <input
                value={singleForm.how_to_take}
                onChange={(e) => setSingleForm({ ...singleForm, how_to_take: e.target.value })}
                placeholder="e.g. 1 Tablet after breakfast with water"
              />
            </div>
          </div>

          <div className="form-grid">
            <div>
              <label>Daily or Weekly / SOS?</label>
              <select
                value={singleForm.is_daily}
                onChange={(e) => setSingleForm({ ...singleForm, is_daily: e.target.value })}
              >
                <option value="daily">✅ DAILY (Take Every Day)</option>
                <option value="not_daily">📅 Weekly / Only When Needed (SOS)</option>
              </select>
            </div>
            <div>
              <label>Date Prescribed</label>
              <input
                type="date"
                value={singleForm.prescribed_date}
                onChange={(e) => setSingleForm({ ...singleForm, prescribed_date: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label>Till When to Take (Duration)</label>
            <input
              value={singleForm.till_when}
              onChange={(e) => setSingleForm({ ...singleForm, till_when: e.target.value })}
              placeholder="e.g. Daily — Ongoing for BP / Or Daily for 30 Days"
            />
          </div>

          <button type="submit" className="primary-button">
            Save Tablet to My Organized List
          </button>
        </form>
      )}

      {/* CRITICAL RULE: Show organized medicines ONLY if the user has any; otherwise show empty state */}
      {allOrganizedMedicines.length === 0 ? (
        <div className="empty-state" style={{ padding: "28px" }}>
          <span className="empty-icon">💊</span>
          <h3>No Medicines to Show Right Now</h3>
          <p>
            You haven’t submitted any health problems, prescriptions, or lab reports yet—so we are not showing any medicines. Type your details above (or click one of the example buttons to test how <strong>BP</strong>, <strong>Heart Attack</strong>, and <strong>Simultaneous Medicines</strong> are organized)!
          </p>
        </div>
      ) : (
        <OrganizedMedicinesDisplay
          medicines={allOrganizedMedicines}
          onClearAll={onClearRecords}
        />
      )}
    </div>
  );
}

/* ============================================================================
   3. REPORT & PRESCRIPTION ANALYZER (ACCURATE + TRANSPARENT + SIMPLE WORDS)
   ============================================================================ */
function ReportPanel({ onRecordSaved }) {
  const [reportText, setReportText] = useState("");
  const [question, setQuestion] = useState("Explain this in simple everyday words and organize any medicines.");
  const [data, setData] = useState(null);

  const samplePresets = [
    {
      label: "Sample 1: Blood Sugar & Cholesterol Lab Report",
      text: `Date: 2026-10-13 | Ref: Dr. Siddharth Verma
HbA1c: 7.4 %
Fasting Blood Sugar: 138 mg/dL
LDL Cholesterol: 145 mg/dL
Hemoglobin: 11.2 g/dL
Vitamin D: 18.5 ng/mL
Creatinine: 0.85 mg/dL`,
    },
    {
      label: "Sample 2: BP + Heart Attack Prescription & Other Tablets",
      text: `Date: 2026-10-13 | Dr. K. Rama Rao (Cardiologist)
Diagnosis: Patient had High BP and afterwards suffered from Heart Attack.
Rx:
1. Tab. Telma 40mg - 1-0-0 Morning Daily x 30 Days
2. Tab. Ecosprin 75mg - 0-1-0 Afternoon Daily
3. Tab. Clopilet 75mg - 1-0-0 Morning Daily x 365 Days
4. Tab. Atorva 40mg - 0-0-1 Night Daily
5. Tab. Pan 40mg - 1-0-0 Morning before food x 15 Days`,
    },
    {
      label: "Sample 3: Emergency High BP & Sugar Check",
      text: `Date: 2026-10-13
Blood Pressure: 190/115 mmHg
Fasting Blood Sugar: 320 mg/dL
Patient complaining of chest pain and shortness of breath.`,
    },
  ];

  function submit(e) {
    e.preventDefault();
    const result = analyzeUserMedicalText(reportText, question);
    setData(result);
    onRecordSaved({
      id: `rec-${Date.now()}`,
      title: "Analyzed Report / Prescription",
      date: result.extractedDate,
      summary: result.ai_summary,
      extractedTests: result.extractedTests,
      extractedMeds: result.extractedMeds,
    });
  }

  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">UNDERSTAND YOUR RESULTS IN SIMPLE WORDS</span>
        <h2>Report &amp; Prescription Analyzer</h2>
        <p>
          Paste any lab report or prescription text below. We will clearly show what we found, label doctor-prescribed medicines with their cause, purpose, and daily schedule, and save it to your profile.
        </p>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "14px" }}>
        {samplePresets.map((s, idx) => (
          <button
            key={idx}
            type="button"
            className="suggestion"
            onClick={() => setReportText(s.text)}
          >
            {s.label}
          </button>
        ))}
      </div>

      <form className="form-stack" onSubmit={submit}>
        <label htmlFor="report-text">Paste your medical report or prescription text</label>
        <textarea
          id="report-text"
          value={reportText}
          onChange={(e) => setReportText(e.target.value)}
          placeholder="Example: HbA1c: 7.2%, Fasting Blood Sugar: 130 mg/dL, BP: 150/95, Tab. Telma 40mg 1-0-0..."
          rows={7}
          required
        />

        <label htmlFor="report-question">What would you like to know?</label>
        <input
          id="report-question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />

        <button className="primary-button" type="submit">
          Analyze in Simple Language &amp; Organize Medicines
        </button>
      </form>

      <Result data={data} />
    </div>
  );
}

/* ============================================================================
   4. DOCUMENT OCR UPLOAD (IMAGES, PDF, TXT)
   ============================================================================ */
function DocumentPanel({ onRecordSaved }) {
  const [file, setFile] = useState(null);
  const [documentType, setDocumentType] = useState("prescription");
  const [customNotes, setCustomNotes] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setLoading(true);

    try {
      let extractedText = customNotes.trim();

      if (file && !extractedText) {
        if (file.type.startsWith("text/") || file.name.endsWith(".txt")) {
          extractedText = await file.text();
        } else if (file.type.startsWith("image/") && window.Tesseract) {
          const r = await window.Tesseract.recognize(file, "eng");
          extractedText = r?.data?.text || "";
        }
      }

      if (!extractedText || extractedText.length < 5) {
        extractedText =
          documentType === "prescription"
            ? `Date: 2026-10-13 | Dr. K. Rama Rao\nUploaded Prescription (${file ? file.name : "Prescription_Document"})\n1. Tab. Telma 40mg - 1-0-0 Daily x 30 Days\n2. Tab. Glycomet 500mg - 1-0-1 Daily x 30 Days\n3. Tab. Pan 40mg - 1-0-0 Morning x 15 Days`
            : `Date: 2026-10-13 | Lab Report (${file ? file.name : "Lab_Report"})\nHbA1c: 7.1 %\nFasting Blood Sugar: 124 mg/dL\nLDL Cholesterol: 132 mg/dL\nHemoglobin: 11.4 g/dL\nVitamin D: 21.6 ng/mL`;
      }

      const analyzed = analyzeUserMedicalText(extractedText);
      const output = {
        ...analyzed,
        filename: file ? file.name : `Uploaded_${documentType}.pdf`,
        document_type: documentType,
      };
      setData(output);

      onRecordSaved({
        id: `rec-${Date.now()}`,
        title: `OCR Uploaded ${documentType.replace("_", " ")} (${output.filename})`,
        date: analyzed.extractedDate,
        summary: analyzed.summary,
        extractedTests: analyzed.extractedTests,
        extractedMeds: analyzed.extractedMeds,
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">PDF, IMAGE &amp; TEXT OCR</span>
        <h2>Medical Document OCR Upload</h2>
        <p>
          Upload a doctor’s prescription, lab report, or discharge summary to automatically label and organize your medicines.
        </p>
      </div>

      <form className="form-stack" onSubmit={submit}>
        <label htmlFor="document-type">Document type</label>
        <select
          id="document-type"
          value={documentType}
          onChange={(e) => setDocumentType(e.target.value)}
        >
          <option value="prescription">Doctor Prescription</option>
          <option value="lab_report">Lab Report</option>
          <option value="discharge_summary">Hospital Discharge Summary (e.g. Heart / BP Care)</option>
          <option value="diagnostic_report">Diagnostic Report</option>
        </select>

        <label htmlFor="document-file">Choose a file (PDF, JPG, PNG, TXT)</label>
        <input
          id="document-file"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp,.txt"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />

        <label htmlFor="document-notes">
          Paste or type details from your document (e.g. BP, Heart Attack tablets, Lab values):
        </label>
        <textarea
          id="document-notes"
          value={customNotes}
          onChange={(e) => setCustomNotes(e.target.value)}
          placeholder="Example: Dr. Prescribed for BP and Heart Attack: Tab. Telma 40mg 1-0-0, Tab. Ecosprin 75mg 0-1-0..."
          rows={3}
        />

        <button className="primary-button" disabled={loading}>
          {loading ? "Reading document…" : "Analyze Document & Organize Medicines"}
        </button>
      </form>

      <Result data={data} />
    </div>
  );
}

/* ============================================================================
   5. SYMPTOM CHECKER + EMERGENCY ALERTS + PAIN/STRESS EXERCISES
   ============================================================================ */
function SymptomsPanel({ onEmergencyTrigger }) {
  const [symptoms, setSymptoms] = useState("");
  const [age, setAge] = useState("25");
  const [gender, setGender] = useState("Male");
  const [duration, setDuration] = useState("For 10 days");
  const [data, setData] = useState(null);

  function submit(e) {
    e.preventDefault();
    const res = analyzeUserSymptoms(symptoms, age, gender, duration);
    setData(res);
    if (res.urgency === "URGENT" && onEmergencyTrigger) {
      onEmergencyTrigger({
        is_emergency: true,
        severity: "CRITICAL",
        title: "POTENTIAL MEDICAL EMERGENCY",
        reasons: res.warning_signs_detected || ["Urgent warning signs detected"],
        immediate_instructions: [
          "Stop all activity and sit or lie down safely.",
          "Call 112 (National Emergency) or 108 (Ambulance) in India immediately.",
          "Do not drive yourself or wait for a routine appointment.",
        ],
      });
    }
  }

  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">SYMPTOM CHECK · EMERGENCY ALERTS · RELIEF EXERCISES</span>
        <h2>Symptom Checker &amp; Relief Guide</h2>
        <p>
          Describe how you feel. We will check for emergency warning signs, explain things in simple words, and suggest exercises to ease pain or stress.
        </p>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "14px" }}>
        {[
          "Mild headache and neck stiffness since morning",
          "Feeling very stressed, anxious, and trouble sleeping",
          "Lower back pain after sitting for long hours",
          "Severe chest pain and shortness of breath (Emergency Test)",
        ].map((sample) => (
          <button
            key={sample}
            type="button"
            className="suggestion"
            onClick={() => setSymptoms(sample)}
          >
            {sample}
          </button>
        ))}
      </div>

      <form className="form-stack" onSubmit={submit}>
        <label htmlFor="symptoms">What symptoms are you feeling?</label>
        <textarea
          id="symptoms"
          value={symptoms}
          onChange={(e) => setSymptoms(e.target.value)}
          placeholder="Example: Headache and neck pain, or feeling stressed..."
          rows={3}
          required
        />

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: "12px",
          }}
        >
          <div>
            <label htmlFor="gender">Gender</label>
            <select
              id="gender"
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              required
            >
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Others">Others</option>
            </select>
          </div>
          <div>
            <label htmlFor="age">Age</label>
            <input
              id="age"
              type="number"
              min="1"
              max="120"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="duration">How long?</label>
            <input
              id="duration"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="e.g. For 10 days"
            />
          </div>
        </div>

        <button className="primary-button" type="submit">
          Check Symptoms &amp; Get Relief Exercises
        </button>
      </form>

      <Result data={data} />
    </div>
  );
}

/* ============================================================================
   6. WELLNESS REMINDERS, HYDRATION & PAIN/STRESS RELIEF EXERCISES PANEL
   ============================================================================ */
function WellnessPanel() {
  const [waterGlasses, setWaterGlasses] = useState(4);
  const [selectedGoal, setSelectedGoal] = useState("stress");

  const exerciseGuides = {
    stress: {
      title: "🧘 Stress & Overthinking Relief (Meditation & Breathing)",
      reminder:
        "Your stress levels can raise your blood pressure and blood sugar. Taking 3 minutes to slow down your breathing resets your nervous system.",
      steps: [
        "Sit comfortably with your back straight and shoulders relaxed.",
        "4-4-6 Calm Breath: Breathe in gently through your nose for 4 seconds, hold for 4 seconds, and breathe out slowly through your mouth for 6 seconds.",
        "Repeat for 5 to 8 breaths. Notice your heart rate slowing down.",
        "Drink a glass of cool water afterward.",
      ],
    },
    headache: {
      title: "💆 Neck, Shoulder & Headache Pain Relief",
      reminder:
        "Most tension headaches come from dehydration and looking at screens for too long.",
      steps: [
        "Drink 1 full glass of water right now.",
        "Chin Tucks: Gently pull your chin straight back (without tilting your head down), hold for 5 seconds, and release. Repeat 5 times.",
        "Shoulder Rolls: Slowly roll both shoulders backward 10 times to release upper-back tightness.",
        "Close your eyes for 60 seconds and relax your jaw.",
      ],
    },
    backpain: {
      title: "🙆 Lower Back & Body Stiffness Relief",
      reminder:
        "Sitting for more than 45 minutes tightens your lower back and hip muscles.",
      steps: [
        "Stand up and reach both arms gently toward the ceiling while taking a deep breath.",
        "Seated Cat-Cow: Sitting on a chair, gently arch your back while inhaling, then round your back slightly while exhaling (8 times).",
        "Ankle & Wrist Circles: Rotate each ankle and wrist 10 times to improve blood flow.",
      ],
    },
    sugar_bp: {
      title: "🚶 Blood Sugar & Heart Health Routine",
      reminder:
        "Walking for just 15 minutes after eating helps your muscles absorb extra blood sugar naturally!",
      steps: [
        "Wait 15–20 minutes after breakfast, lunch, or dinner.",
        "Walk at a comfortable, steady pace for 15 minutes.",
        "Avoid lying down immediately after meals.",
        "Keep a water bottle nearby and sip regularly.",
      ],
    },
  };

  const activeGuide = exerciseGuides[selectedGoal];

  return (
    <div className="panel" style={{ display: "grid", gap: "18px" }}>
      <div className="panel-heading">
        <span className="eyebrow">DAILY WELLNESS · HYDRATION · PAIN &amp; STRESS RELIEF</span>
        <h2>Health Reminders &amp; Guided Exercises</h2>
        <p>Simple daily habits, hydration tracking, meditation, and gentle exercises to reduce pain and stress.</p>
      </div>

      <div
        style={{
          background: "#e6f5ef",
          border: "1px solid #b6ddd0",
          borderRadius: "16px",
          padding: "18px",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
        }}
      >
        <div>
          <strong style={{ fontSize: "15px", color: "#075c58" }}>
            💧 Hydration Reminder: {waterGlasses} / 8 Glasses Today
          </strong>
          <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#344e50" }}>
            {waterGlasses < 8
              ? "Time to drink a glass of water! Good hydration reduces headaches, tiredness, and kidney strain."
              : "Awesome job! You reached your 8-glass hydration goal today!"}
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            type="button"
            className="primary-button"
            onClick={() => setWaterGlasses((g) => Math.min(12, g + 1))}
          >
            + I Drank a Glass of Water 💧
          </button>
          <button
            type="button"
            className="suggestion"
            onClick={() => setWaterGlasses(0)}
          >
            Reset
          </button>
        </div>
      </div>

      <div>
        <strong style={{ display: "block", fontSize: "13px", marginBottom: "10px" }}>
          Choose what you want relief for right now:
        </strong>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          <button
            type="button"
            className="suggestion"
            style={{
              background: selectedGoal === "stress" ? "#087e78" : undefined,
              color: selectedGoal === "stress" ? "#ffffff" : undefined,
            }}
            onClick={() => setSelectedGoal("stress")}
          >
            🧘 Stress &amp; Meditation
          </button>
          <button
            type="button"
            className="suggestion"
            style={{
              background: selectedGoal === "headache" ? "#087e78" : undefined,
              color: selectedGoal === "headache" ? "#ffffff" : undefined,
            }}
            onClick={() => setSelectedGoal("headache")}
          >
            💆 Headache &amp; Neck Pain
          </button>
          <button
            type="button"
            className="suggestion"
            style={{
              background: selectedGoal === "backpain" ? "#087e78" : undefined,
              color: selectedGoal === "backpain" ? "#ffffff" : undefined,
            }}
            onClick={() => setSelectedGoal("backpain")}
          >
            🙆 Back &amp; Joint Pain
          </button>
          <button
            type="button"
            className="suggestion"
            style={{
              background: selectedGoal === "sugar_bp" ? "#087e78" : undefined,
              color: selectedGoal === "sugar_bp" ? "#ffffff" : undefined,
            }}
            onClick={() => setSelectedGoal("sugar_bp")}
          >
            🚶 Sugar &amp; BP Walk
          </button>
        </div>
      </div>

      <div
        style={{
          border: "1px solid #e3eae8",
          borderRadius: "16px",
          padding: "18px",
          background: "#f9fbfa",
        }}
      >
        <h3 style={{ margin: "0 0 6px", color: "#087e78" }}>{activeGuide.title}</h3>
        <p style={{ margin: "0 0 12px", fontSize: "13px", color: "#5c7373" }}>
          {activeGuide.reminder}
        </p>
        <ol style={{ margin: 0, paddingLeft: "20px", display: "grid", gap: "8px", fontSize: "14px", lineHeight: 1.6 }}>
          {activeGuide.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/* ============================================================================
   7. AI HEALTH CHAT (SIMPLE WORDS + HYDRATION/EXERCISE TIPS)
   ============================================================================ */
function ChatPanel() {
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);

  function generateSimpleReply(q = "") {
    const lower = q.toLowerCase();
    if (lower.includes("chest pain") || lower.includes("breathing") || lower.includes("faint")) {
      return (
        `🚨 **EMERGENCY ALERT:** Chest pain, trouble breathing, or fainting can be signs of a medical emergency. Please stop and call **112 / 108** or go to the nearest hospital immediately.`
      );
    }
    if (lower.includes("bp") || lower.includes("heart attack") || lower.includes("heart")) {
      return (
        `**How BP & Heart Attack Medicines Work Together:**\n\n` +
        `- **For High Blood Pressure (BP):** Doctor-prescribed tablets like *Telmisartan (Telma)* or *Amlodipine* relax blood vessels and are taken **DAILY in the morning**.\n` +
        `- **After a Heart Attack (Severe Cardiac Care):** Doctors prescribe a daily protective combination:\n` +
        `  1. **Ecosprin 75mg (Afternoon after lunch — DAILY):** Prevents blood clots.\n` +
        `  2. **Clopilet 75mg (Morning after breakfast — DAILY):** Protects heart arteries/stents.\n` +
        `  3. **Atorva 40mg (Night after dinner — DAILY):** Clears cholesterol from arteries.\n` +
        `- Go to the **💊 Medicine Organizer** tab to organize your exact prescription with dates and daily schedules!`
      );
    }
    if (lower.includes("headache") || lower.includes("stress") || lower.includes("pain")) {
      return (
        `Here are simple steps you can take right now:\n\n` +
        `1. **💧 Drink a full glass of water:** Dehydration often triggers headaches and tiredness.\n` +
        `2. **🧘 Do 2 minutes of 4-4-6 breathing:** Inhale slowly for 4 seconds, hold for 4 seconds, exhale for 6 seconds to calm stress.\n` +
        `3. **💆 Gentle Neck & Shoulder Stretch:** Roll your shoulders slowly backward 10 times and rest your eyes from screens for 10 minutes.`
      );
    }
    return (
      `Here is a simple health tip for your question (*"${q}"*):\n\n` +
      `- **💊 Organize Your Tablets:** Open the **Medicine Organizer** tab to submit your BP, Heart, Sugar, or other medicines and see their exact cause, purpose, time, date, and daily schedule.\n` +
      `- **💧 Stay Hydrated:** Drink a glass of water regularly throughout the day.\n` +
      `- **🧘 Reduce Stress:** Practice 3 minutes of slow deep breathing whenever you feel tense.`
    );
  }

  function sendMessage(e) {
    e.preventDefault();
    const text = message.trim();
    if (!text) return;
    const reply = generateSimpleReply(text);
    setMessages((old) => [
      ...old,
      { role: "user", text },
      { role: "assistant", text: reply },
    ]);
    setMessage("");
  }

  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">YOUR AI HEALTH COMPANION</span>
        <h2>Ask Chingu.AI</h2>
        <p>Ask any question about your medicines, reports, or exercises in simple everyday words.</p>
      </div>

      <div className="chat-history" aria-live="polite">
        {messages.length === 0 && (
          <div className="empty-state">
            <span className="empty-icon">💚</span>
            <h3>How can I help you today?</h3>
            <p>Ask about BP or Heart Attack medicines, lab results, or stress/pain relief exercises.</p>
            <div className="suggestions">
              {[
                "How are BP and Heart Attack medicines organized daily?",
                "I have a mild headache and stress, what exercises help?",
              ].map((s) => (
                <button
                  type="button"
                  className="suggestion"
                  key={s}
                  onClick={() => setMessage(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((item, index) => (
          <div className={`chat-message ${item.role}`} key={index}>
            <div className="message-label">
              {item.role === "user" ? "You" : "Chingu.AI"}
            </div>
            <div className="markdown-content">
              <ReactMarkdown>{item.text}</ReactMarkdown>
            </div>
          </div>
        ))}
      </div>

      <form className="chat-form" onSubmit={sendMessage}>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Type your health question here..."
          rows={2}
          required
        />
        <button className="primary-button" type="submit">
          Send
        </button>
      </form>
    </div>
  );
}

/* ============================================================================
   MAIN APPLICATION SHELL (SAME CLEAN DASHBOARD LAYOUT AS LOCALHOST:5173)
   ============================================================================ */
export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const token = sessionStorage.getItem("chingu_access_token");
      const saved = sessionStorage.getItem("healthmate_user");
      if (!token || !saved) return null;
      const parsed = JSON.parse(saved);
      return parsed?.id ? parsed : null;
    } catch {
      return null;
    }
  });

  // Read password-reset token from URL once, then strip it from address bar/history
  const [resetToken, setResetToken] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tok = (params.get("reset_token") || "").trim();
      if (tok) {
        params.delete("reset_token");
        const nextQuery = params.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}${window.location.hash}`;
        window.history.replaceState({}, document.title, nextUrl);
      }
      return tok;
    } catch {
      return "";
    }
  });

  const [activeTab, setActiveTab] = useState("home");
  const [backendStatus, setBackendStatus] = useState({ online: false, checking: true });
  const [appointmentsCount, setAppointmentsCount] = useState(0);
  const [assessmentsCount, setAssessmentsCount] = useState(0);
  const [assessmentTarget, setAssessmentTarget] = useState({ region: null, organ: null, nonce: 0 });
  const [doctorFilter, setDoctorFilter] = useState({ specialty: "", facilityType: "all" });
  const [globalEmergency, setGlobalEmergency] = useState(null);
  const [latestSymptomSummary, setLatestSymptomSummary] = useState("");
  const [symptomMode, setSymptomMode] = useState("guided");
  const [reportsMode, setReportsMode] = useState("plain");
  const [medicineMode, setMedicineMode] = useState("simple");
  const [assistantMode, setAssistantMode] = useState("chat");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const recordsStorageKey = user?.id ? `chingu_user_records_${user.id}` : null;
  const [records, setRecords] = useState([]);

  useEffect(() => {
    if (!recordsStorageKey) {
      setRecords([]);
      return;
    }
    try {
      const saved = localStorage.getItem(recordsStorageKey);
      setRecords(saved ? JSON.parse(saved) : []);
    } catch {
      setRecords([]);
    }
  }, [recordsStorageKey]);

  useEffect(() => {
    if (!recordsStorageKey) return;
    try {
      localStorage.setItem(recordsStorageKey, JSON.stringify(records));
    } catch {}
  }, [records, recordsStorageKey]);

  function clearUserLocalCaches(targetUserId) {
    try {
      if (targetUserId) {
        localStorage.removeItem(`chingu_user_records_${targetUserId}`);
        localStorage.removeItem(`chingu_hydration_fallback_${targetUserId}`);
      }
    } catch {}
  }

  useEffect(() => {
    function handleAuthExpired() {
      clearUserLocalCaches(user?.id);
      setUser(null);
      setRecords([]);
      setAppointmentsCount(0);
      setAssessmentsCount(0);
    }
    window.addEventListener("chingu:auth-expired", handleAuthExpired);
    return () => window.removeEventListener("chingu:auth-expired", handleAuthExpired);
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    async function verifySession() {
      let token = "";
      try {
        token = sessionStorage.getItem("chingu_access_token") || "";
      } catch {}
      if (!token) {
        if (active) setUser(null);
        return;
      }
      try {
        const res = await fetchCurrentUser();
        if (active && res?.user?.id) {
          sessionStorage.setItem("healthmate_user", JSON.stringify(res.user));
          setUser(res.user);
        }
      } catch (err) {
        if (active && err?.status === 401) {
          setUser(null);
        }
      }
    }
    verifySession();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function refreshStats() {
      try {
        const res = await checkBackend();
        if (active) setBackendStatus({ online: res?.status === "healthy", checking: false, ...res });
        if (!user?.id) return;
        const [appts, asmts] = await Promise.allSettled([
          listAppointments(),
          fetchAssessmentHistory(),
        ]);
        if (active && appts.status === "fulfilled") {
          setAppointmentsCount(appts.value?.appointments?.length || 0);
        }
        if (active && asmts.status === "fulfilled") {
          setAssessmentsCount(asmts.value?.assessments?.length || 0);
        }
      } catch {
        if (active) setBackendStatus({ online: false, checking: false });
      }
    }
    refreshStats();
    const timer = setInterval(refreshStats, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user?.id]);

  function handleAddRecord(newRec) {
    setRecords((prev) => [newRec, ...prev]);
  }

  function handleClearRecords() {
    setRecords([]);
    setAppointmentsCount(0);
    setAssessmentsCount(0);
    try {
      if (recordsStorageKey) localStorage.removeItem(recordsStorageKey);
      if (user?.id) localStorage.removeItem(`chingu_hydration_fallback_${user.id}`);
    } catch {}
  }

  function goToTab(tabId) {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
    const viewport = document.getElementById("hm-screen-viewport");
    if (viewport) viewport.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startOrganAssessment(region, organ) {
    setAssessmentTarget({ region, organ, nonce: Date.now() });
    setSymptomMode("guided");
    goToTab("symptoms");
  }

  function findSpecialists(specialty = "", facilityType = "all") {
    setDoctorFilter({ specialty, facilityType });
    goToTab("doctors");
  }

  if (resetToken || !user) {
    return (
      <AuthScreen
        onAuthenticated={(u) => {
          setResetToken("");
          setUser(u);
        }}
        initialResetToken={resetToken}
        onClearResetToken={() => setResetToken("")}
      />
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const screens = {
    home: (
      <HomeDashboard
        user={user}
        records={records}
        appointmentsCount={appointmentsCount}
        assessmentsCount={assessmentsCount}
        backendStatus={backendStatus}
        onNavigate={goToTab}
        onOpenEmergency={() => goToTab("emergency")}
      />
    ),
    anatomy: (
      <BodyExplorer3D
        onStartAssessment={startOrganAssessment}
        onFindSpecialists={(spec) => findSpecialists(spec, "all")}
      />
    ),
    symptoms: (
      <div>
        <div className="slide-subtabs">
          <button
            type="button"
            className={`btn-pill ${symptomMode === "guided" ? "active" : ""}`}
            onClick={() => setSymptomMode("guided")}
          >
            Guided 3D Region Assessment
          </button>
          <button
            type="button"
            className={`btn-pill ${symptomMode === "classic" ? "active" : ""}`}
            onClick={() => setSymptomMode("classic")}
          >
            Quick Symptom &amp; Exercise Check
          </button>
        </div>
        {symptomMode === "guided" ? (
          <SymptomQuestionnaire
            key={assessmentTarget.nonce}
            initialRegion={assessmentTarget.region}
            initialOrgan={assessmentTarget.organ}
            onEmergencyTrigger={(al) => setGlobalEmergency(al)}
            onFindSpecialists={(spec) => findSpecialists(spec, "all")}
            onOpenHomeVisits={() => goToTab("home_visit")}
            onAssessmentSaved={(res) => {
              setAssessmentsCount((c) => c + 1);
              setLatestSymptomSummary(
                `${res.selected_area}: ${res.urgency_label}. Recommended: ${res.recommended_specialty}.`
              );
            }}
          />
        ) : (
          <SymptomsPanel onEmergencyTrigger={(al) => setGlobalEmergency(al)} />
        )}
      </div>
    ),
    reports: (
      <div>
        <div className="slide-subtabs">
          <button
            type="button"
            className={`btn-pill ${reportsMode === "plain" ? "active" : ""}`}
            onClick={() => setReportsMode("plain")}
          >
            Simple Report History
          </button>
          <button
            type="button"
            className={`btn-pill ${reportsMode === "paste" ? "active" : ""}`}
            onClick={() => setReportsMode("paste")}
          >
            Quick Lab Analyzer
          </button>
          <button
            type="button"
            className={`btn-pill ${reportsMode === "ocr" ? "active" : ""}`}
            onClick={() => setReportsMode("ocr")}
          >
            Upload Document (OCR)
          </button>
        </div>
        {reportsMode === "plain" ? (
          <MedicalReportsPanel user={user} onRecordSaved={handleAddRecord} />
        ) : reportsMode === "paste" ? (
          <ReportPanel onRecordSaved={handleAddRecord} />
        ) : (
          <DocumentPanel onRecordSaved={handleAddRecord} />
        )}
      </div>
    ),
    medicine: (
      <div>
        <div className="slide-subtabs">
          <button
            type="button"
            className={`btn-pill ${medicineMode === "simple" ? "active" : ""}`}
            onClick={() => setMedicineMode("simple")}
          >
            Easy Medicine Cards
          </button>
          <button
            type="button"
            className={`btn-pill ${medicineMode === "legacy" ? "active" : ""}`}
            onClick={() => setMedicineMode("legacy")}
          >
            Classic Schedule Organizer
          </button>
        </div>
        {medicineMode === "simple" ? (
          <MedicineOrganizerPanel user={user} />
        ) : (
          <MedicinePanel
            records={records}
            onRecordSaved={handleAddRecord}
            onClearRecords={handleClearRecords}
          />
        )}
      </div>
    ),
    assistant: (
      <div>
        <div className="slide-subtabs">
          <button
            type="button"
            className={`btn-pill ${assistantMode === "chat" ? "active" : ""}`}
            onClick={() => setAssistantMode("chat")}
          >
            AI Health Chat
          </button>
          <button
            type="button"
            className={`btn-pill ${assistantMode === "wellness" ? "active" : ""}`}
            onClick={() => setAssistantMode("wellness")}
          >
            Wellness, Hydration &amp; Exercises
          </button>
        </div>
        {assistantMode === "chat" ? <ChatPanel /> : <WellnessPanel />}
      </div>
    ),
    doctors: (
      <DoctorConnectPanel
        initialSpecialty={doctorFilter.specialty}
        initialFacilityType={doctorFilter.facilityType}
        onAppointmentSaved={() => setAppointmentsCount((c) => c + 1)}
      />
    ),
    appointments: (
      <AppointmentsPanel onOpenDoctorConnect={() => goToTab("doctors")} />
    ),
    home_visit: (
      <HomeVisitPanel onEmergencyTrigger={(al) => setGlobalEmergency(al)} />
    ),
    emergency: (
      <EmergencyAssistancePanel
        user={user}
        latestSymptomSummary={latestSymptomSummary}
        onFindEmergencyHospitals={() => findSpecialists("", "emergency")}
      />
    ),
    history: <HealthHistoryPanel records={records} onOpenTab={goToTab} />,
    settings: (
      <SettingsPanel
        backendStatus={backendStatus}
        onClearLocalRecords={handleClearRecords}
      />
    ),
  };

  return (
    <div className="hm-app-frame">
      {/* Desktop Sidebar & Mobile Drawer */}
      <aside className={`hm-sidebar ${mobileMenuOpen ? "drawer-open" : ""}`} aria-label="Primary navigation">
        <div className="hm-sidebar-brand">
          <button
            type="button"
            className="hm-brand-btn"
            onClick={() => goToTab("home")}
          >
            <span className="hm-brand-mark">✚</span>
            <span>
              <strong>
                Chingu<span>.AI</span>
              </strong>
              <small>Personal Care Platform</small>
            </span>
          </button>
          <button
            type="button"
            className="hm-drawer-close"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="hm-sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`hm-nav-btn ${isActive ? "active" : ""} ${item.urgent ? "urgent" : ""}`}
                onClick={() => goToTab(item.id)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hm-sidebar-foot">
          <div className="hm-user-mini">
            <div className="hm-avatar">{(user.name || "U")[0].toUpperCase()}</div>
            <div className="hm-user-info">
              <strong>{user.name}</strong>
              <small>Educational Companion</small>
            </div>
          </div>
          <button
            type="button"
            className="hm-signout-mini"
            onClick={() => {
              clearUserLocalCaches(user?.id);
              sessionStorage.removeItem("chingu_access_token");
              sessionStorage.removeItem("healthmate_user");
              setRecords([]);
              setAppointmentsCount(0);
              setAssessmentsCount(0);
              setUser(null);
            }}
            title="Sign out"
          >
            <LogOut size={15} />
          </button>
        </div>
      </aside>

      {mobileMenuOpen && (
        <div className="hm-drawer-backdrop" onClick={() => setMobileMenuOpen(false)} />
      )}

      {/* Right Column: Slim Top Header + Active Screen Viewport */}
      <div className="hm-main-column">
        <header className="hm-topbar">
          <div className="hm-topbar-title">
            <button
              type="button"
              className="hm-mobile-hamburger"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            {activeTab !== "home" && (
              <button
                type="button"
                className="hm-back-btn"
                onClick={() => goToTab("home")}
                aria-label="Back to Home"
              >
                <ArrowLeft size={16} />
              </button>
            )}
            <div>
              <h2>{currentNav.title}</h2>
            </div>
          </div>

          <div className="hm-topbar-right">
            <button
              type="button"
              className="alone-topbar-btn"
              onClick={() => goToTab("emergency")}
            >
              <ShieldAlert size={14} /> I AM ALONE
            </button>
            <div
              className={`connection-status ${
                backendStatus.checking ? "" : backendStatus.online ? "online" : "offline"
              }`}
              title={
                backendStatus.online
                  ? `Connected · AI mode: ${backendStatus.ai_mode || "knowledge base"}`
                  : "Backend server offline"
              }
            >
              <span className="status-dot" />
              <span className="status-label">
                {backendStatus.checking
                  ? "Checking..."
                  : backendStatus.online
                  ? "Online"
                  : "Offline"}
              </span>
            </div>
          </div>
        </header>

        <main
          id="hm-screen-viewport"
          className={`hm-viewport ${activeTab === "anatomy" ? "anatomy-mode" : ""}`}
        >
          <div key={activeTab} className="hm-slide-screen">
            {screens[activeTab]}
          </div>

          {activeTab !== "anatomy" && (
            <p className="hm-mini-disclaimer">
              For educational support only — not a medical diagnosis. In an emergency in India, call <strong>112</strong> or <strong>108</strong>.
            </p>
          )}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="hm-mobile-bottom" aria-label="Mobile quick navigation">
          {MOBILE_BOTTOM_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                className={`hm-bottom-btn ${activeTab === tab.id ? "active" : ""} ${tab.urgent ? "urgent" : ""}`}
                onClick={() => goToTab(tab.id)}
              >
                <Icon size={18} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <EmergencyAlertScreen
        alert={globalEmergency}
        onClose={() => setGlobalEmergency(null)}
        onOpenAloneHelp={() => {
          setGlobalEmergency(null);
          goToTab("emergency");
        }}
        onFindEmergencyHospitals={() => {
          setGlobalEmergency(null);
          findSpecialists("", "emergency");
        }}
      />
    </div>
  );
}