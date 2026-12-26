"""
Chingu.AI — Anatomical Regions & Organ Knowledge Registry
Single backend source of truth for body regions, internal organs, beginner-friendly
descriptions, specialty mappings, and common warning signs.
"""

from __future__ import annotations

from typing import Any

ANATOMY_REGIONS: dict[str, dict[str, Any]] = {
    "head": {
        "id": "head",
        "name": "Head",
        "color": "#16a085",
        "specialty": "Neurologist",
        "summary": "Houses the brain, major sensory organs (eyes, ears, nose, mouth), jaw, and protective skull.",
        "organs": [
            {
                "id": "brain",
                "name": "Brain",
                "specialty": "Neurologist",
                "description": "Controls thought, memory, emotion, speech, movement, breathing, and sensory processing.",
                "common_symptoms": ["Headache", "Dizziness", "Memory changes", "Numbness", "Confusion"],
            },
            {
                "id": "eyes",
                "name": "Eyes",
                "specialty": "Ophthalmologist",
                "description": "Light-sensing organs that work with the brain to produce vision.",
                "common_symptoms": ["Blurred vision", "Redness", "Eye strain", "Watering", "Pain"],
            },
            {
                "id": "ears",
                "name": "Ears",
                "specialty": "ENT Specialist",
                "description": "Responsible for hearing and maintaining body balance via the inner ear.",
                "common_symptoms": ["Ear pain", "Ringing (tinnitus)", "Hearing loss", "Blocked feeling", "Vertigo"],
            },
            {
                "id": "nose",
                "name": "Nose",
                "specialty": "ENT Specialist",
                "description": "Filters, warms, and moistens air you breathe and supports your sense of smell.",
                "common_symptoms": ["Congestion", "Runny nose", "Sinus pressure", "Nosebleed", "Reduced smell"],
            },
            {
                "id": "mouth",
                "name": "Mouth",
                "specialty": "Dentist",
                "description": "Contains teeth, gums, and tongue for chewing, tasting, speaking, and starting digestion.",
                "common_symptoms": ["Toothache", "Ulcers", "Bleeding gums", "Dry mouth", "Soreness"],
            },
            {
                "id": "jaw",
                "name": "Jaw",
                "specialty": "Dentist",
                "description": "Movable bone structure (mandible and TMJ joint) enabling chewing and speech.",
                "common_symptoms": ["Jaw pain", "Clicking", "Stiffness", "Swelling", "Difficulty chewing"],
            },
            {
                "id": "skull",
                "name": "Skull",
                "specialty": "General Physician",
                "description": "Strong bony structure that shields the brain and anchors facial muscles.",
                "common_symptoms": ["Scalp tenderness", "Impact injury", "Localized bump", "Pressure"],
            },
        ],
    },
    "neck": {
        "id": "neck",
        "name": "Neck",
        "color": "#2ecc71",
        "specialty": "ENT Specialist",
        "summary": "Connects the head to the torso and carries the airway, food pipe, thyroid gland, major blood vessels, and cervical spine.",
        "organs": [
            {
                "id": "throat",
                "name": "Throat",
                "specialty": "ENT Specialist",
                "description": "Includes the pharynx and larynx for swallowing food and carrying air to the lungs.",
                "common_symptoms": ["Sore throat", "Hoarseness", "Difficulty swallowing", "Cough", "Lump feeling"],
            },
            {
                "id": "thyroid",
                "name": "Thyroid Region",
                "specialty": "Endocrinologist",
                "description": "Butterfly-shaped gland at the front of the neck that regulates metabolism, energy, and temperature.",
                "common_symptoms": ["Neck swelling", "Fatigue", "Weight change", "Palpitations", "Cold/heat sensitivity"],
            },
            {
                "id": "cervical_spine",
                "name": "Cervical Spine",
                "specialty": "Orthopaedic Specialist",
                "description": "Top seven vertebrae (C1–C7) supporting head movement and protecting the upper spinal cord.",
                "common_symptoms": ["Stiff neck", "Radiating shoulder pain", "Tingling arms", "Muscle spasm"],
            },
        ],
    },
    "chest": {
        "id": "chest",
        "name": "Chest",
        "color": "#0d9488",
        "specialty": "Cardiologist",
        "summary": "Protected by the rib cage, containing the heart, both lungs, major blood vessels, and chest wall tissues.",
        "organs": [
            {
                "id": "heart",
                "name": "Heart",
                "specialty": "Cardiologist",
                "description": "Muscular pump that circulates oxygen-rich blood throughout your entire body.",
                "common_symptoms": ["Chest pressure", "Palpitations", "Shortness of breath", "Fatigue", "Dizziness"],
            },
            {
                "id": "right_lung",
                "name": "Right Lung",
                "specialty": "Pulmonologist",
                "description": "Three-lobed lung that absorbs oxygen into the bloodstream and releases carbon dioxide.",
                "common_symptoms": ["Cough", "Shortness of breath", "Wheezing", "Right chest pain on breathing"],
            },
            {
                "id": "left_lung",
                "name": "Left Lung",
                "specialty": "Pulmonologist",
                "description": "Two-lobed lung shaped to make room for the heart; handles oxygen and carbon dioxide exchange.",
                "common_symptoms": ["Cough", "Shortness of breath", "Wheezing", "Left chest pain on breathing"],
            },
            {
                "id": "ribs",
                "name": "Ribs",
                "specialty": "Orthopaedic Specialist",
                "description": "Curved bones forming a protective cage around the heart and lungs and assisting breathing.",
                "common_symptoms": ["Rib tenderness", "Pain when twisting", "Sharp pain after cough or injury"],
            },
            {
                "id": "breast_tissue",
                "name": "Breast Tissue",
                "specialty": "Gynaecologist",
                "description": "Glandular, fatty, and connective tissue on the chest wall; present in all sexes and evaluated for lumps or pain.",
                "common_symptoms": ["Tenderness", "Lump", "Skin change", "Swelling"],
            },
        ],
    },
    "abdomen": {
        "id": "abdomen",
        "name": "Abdomen",
        "color": "#14b8a6",
        "specialty": "Gastroenterologist",
        "summary": "Contains core digestive and filtering organs including stomach, liver, pancreas, spleen, intestines, kidneys, gallbladder, and appendix.",
        "organs": [
            {
                "id": "stomach",
                "name": "Stomach",
                "specialty": "Gastroenterologist",
                "description": "Breaks down food with digestive acids and enzymes before sending it to the small intestine.",
                "common_symptoms": ["Acidity/heartburn", "Nausea", "Upper stomach pain", "Bloating", "Indigestion"],
            },
            {
                "id": "liver",
                "name": "Liver",
                "specialty": "Gastroenterologist",
                "description": "Filters blood, produces bile for fat digestion, stores energy, and processes medicines.",
                "common_symptoms": ["Upper-right discomfort", "Fatigue", "Yellowing eyes/skin", "Dark urine"],
            },
            {
                "id": "pancreas",
                "name": "Pancreas",
                "specialty": "Gastroenterologist",
                "description": "Produces digestive enzymes and regulates blood sugar using insulin and glucagon.",
                "common_symptoms": ["Deep upper-abdominal pain", "Pain radiating to back", "Nausea", "Loss of appetite"],
            },
            {
                "id": "spleen",
                "name": "Spleen",
                "specialty": "General Physician",
                "description": "Filters old blood cells and helps the immune system fight infections.",
                "common_symptoms": ["Upper-left fullness", "Tenderness under left ribs", "Fatigue"],
            },
            {
                "id": "small_intestine",
                "name": "Small Intestine",
                "specialty": "Gastroenterologist",
                "description": "Long coiled tube that absorbs most nutrients, vitamins, and water from food.",
                "common_symptoms": ["Cramping", "Gas/bloating", "Diarrhea", "Nausea"],
            },
            {
                "id": "large_intestine",
                "name": "Large Intestine",
                "specialty": "Gastroenterologist",
                "description": "Absorbs remaining water and forms stool for elimination.",
                "common_symptoms": ["Constipation", "Diarrhea", "Lower cramping", "Changes in bowel habits"],
            },
            {
                "id": "kidneys",
                "name": "Kidneys",
                "specialty": "Nephrologist",
                "description": "Bean-shaped organs that filter waste and excess fluid from blood to make urine.",
                "common_symptoms": ["Flank/side-back pain", "Burning urination", "Swelling in ankles", "Urinary changes"],
            },
            {
                "id": "appendix",
                "name": "Appendix",
                "specialty": "General Surgeon",
                "description": "Small finger-shaped pouch attached to the lower-right large intestine.",
                "common_symptoms": ["Lower-right belly pain", "Loss of appetite", "Nausea", "Fever"],
            },
            {
                "id": "gallbladder",
                "name": "Gallbladder",
                "specialty": "Gastroenterologist",
                "description": "Stores and releases bile produced by the liver to help digest fatty foods.",
                "common_symptoms": ["Right-upper pain after meals", "Nausea", "Indigestion"],
            },
        ],
    },
    "pelvis": {
        "id": "pelvis",
        "name": "Pelvic Region",
        "color": "#06b6d4",
        "specialty": "Urologist",
        "summary": "Supports body weight and protects the urinary bladder, reproductive organs, lower bowel, and pelvic floor.",
        "organs": [
            {
                "id": "bladder",
                "name": "Urinary Bladder",
                "specialty": "Urologist",
                "description": "Hollow muscular organ that stores urine before release.",
                "common_symptoms": ["Frequent urination", "Burning sensation", "Lower pelvic pressure", "Urgency"],
            },
            {
                "id": "reproductive_organs",
                "name": "Reproductive Organs",
                "specialty": "Gynaecologist",
                "description": "Internal and external structures involved in reproductive and hormonal health (varies by biological sex).",
                "common_symptoms": ["Pelvic cramping", "Irregular bleeding", "Pain", "Swelling"],
            },
            {
                "id": "pelvic_floor",
                "name": "Pelvic Structures & Floor",
                "specialty": "Urologist",
                "description": "Pelvic bones, ligaments, and supportive muscles cradling lower organs.",
                "common_symptoms": ["Deep pelvic ache", "Heaviness", "Pain when sitting or lifting"],
            },
        ],
    },
    "back": {
        "id": "back",
        "name": "Back & Spine",
        "color": "#0f766e",
        "specialty": "Orthopaedic Specialist",
        "summary": "Runs from the upper thoracic spine to the lower lumbar region, protecting the spinal cord and supporting posture and movement.",
        "organs": [
            {
                "id": "thoracic_spine",
                "name": "Upper & Mid Back (Thoracic)",
                "specialty": "Orthopaedic Specialist",
                "description": "Middle spine connected to the rib cage providing torso stability.",
                "common_symptoms": ["Upper back tightness", "Shoulder blade ache", "Postural stiffness"],
            },
            {
                "id": "lumbar_spine",
                "name": "Lower Back (Lumbar)",
                "specialty": "Orthopaedic Specialist",
                "description": "Weight-bearing lower spine supporting bending, lifting, and walking.",
                "common_symptoms": ["Lower back ache", "Sciatica / leg pain", "Stiffness", "Muscle spasm"],
            },
            {
                "id": "back_kidneys",
                "name": "Flank / Kidney Area",
                "specialty": "Nephrologist",
                "description": "Posterior area flanking the lower spine where both kidneys lie beneath the lower ribs.",
                "common_symptoms": ["One-sided flank ache", "Pain spreading to groin", "Fever with urinary symptoms"],
            },
        ],
    },
    "left_arm": {
        "id": "left_arm",
        "name": "Left Arm",
        "color": "#10b981",
        "specialty": "Orthopaedic Specialist",
        "summary": "Includes the left shoulder, upper arm, elbow, forearm, and wrist.",
        "organs": [
            {"id": "left_shoulder", "name": "Left Shoulder", "specialty": "Orthopaedic Specialist", "description": "Ball-and-socket joint offering wide arm movement.", "common_symptoms": ["Shoulder pain", "Stiffness", "Clicking", "Weakness"]},
            {"id": "left_upper_arm", "name": "Left Upper Arm", "specialty": "Orthopaedic Specialist", "description": "Contains the humerus bone, biceps, and triceps muscles.", "common_symptoms": ["Muscle ache", "Cramping", "Radiating discomfort"]},
            {"id": "left_elbow", "name": "Left Elbow", "specialty": "Orthopaedic Specialist", "description": "Hinge joint connecting upper arm and forearm.", "common_symptoms": ["Joint ache", "Swelling", "Tendon pain"]},
            {"id": "left_forearm", "name": "Left Forearm", "specialty": "Orthopaedic Specialist", "description": "Radius and ulna bones with muscles controlling wrist and hand motion.", "common_symptoms": ["Strain", "Numbness", "Bruising", "Tightness"]},
            {"id": "left_wrist", "name": "Left Wrist", "specialty": "Orthopaedic Specialist", "description": "Complex joint enabling hand rotation and grip.", "common_symptoms": ["Sprain", "Tingling", "Swelling", "Pain on typing"]},
        ],
    },
    "right_arm": {
        "id": "right_arm",
        "name": "Right Arm",
        "color": "#10b981",
        "specialty": "Orthopaedic Specialist",
        "summary": "Includes the right shoulder, upper arm, elbow, forearm, and wrist.",
        "organs": [
            {"id": "right_shoulder", "name": "Right Shoulder", "specialty": "Orthopaedic Specialist", "description": "Ball-and-socket joint offering wide arm movement.", "common_symptoms": ["Shoulder pain", "Stiffness", "Clicking", "Weakness"]},
            {"id": "right_upper_arm", "name": "Right Upper Arm", "specialty": "Orthopaedic Specialist", "description": "Contains the humerus bone, biceps, and triceps muscles.", "common_symptoms": ["Muscle ache", "Cramping", "Soreness"]},
            {"id": "right_elbow", "name": "Right Elbow", "specialty": "Orthopaedic Specialist", "description": "Hinge joint connecting upper arm and forearm.", "common_symptoms": ["Joint ache", "Swelling", "Tendon pain"]},
            {"id": "right_forearm", "name": "Right Forearm", "specialty": "Orthopaedic Specialist", "description": "Radius and ulna bones with muscles controlling wrist and hand motion.", "common_symptoms": ["Strain", "Numbness", "Bruising", "Tightness"]},
            {"id": "right_wrist", "name": "Right Wrist", "specialty": "Orthopaedic Specialist", "description": "Complex joint enabling hand rotation and grip.", "common_symptoms": ["Sprain", "Tingling", "Swelling", "Pain on grip"]},
        ],
    },
    "left_hand": {
        "id": "left_hand",
        "name": "Left Hand",
        "color": "#34d399",
        "specialty": "Orthopaedic Specialist",
        "summary": "Left palm, knuckles, thumb, and fingers supporting fine motor tasks and touch.",
        "organs": [
            {"id": "left_palm", "name": "Left Palm & Knuckles", "specialty": "Orthopaedic Specialist", "description": "Metacarpal bones, tendons, and nerves for grip and sensation.", "common_symptoms": ["Swelling", "Numbness", "Joint stiffness", "Rash"]},
            {"id": "left_fingers", "name": "Left Fingers & Thumb", "specialty": "Orthopaedic Specialist", "description": "Small joints and sensitive nerve endings used for precision touch.", "common_symptoms": ["Tingling", "Stiffness", "Cut/injury", "Color change"]},
        ],
    },
    "right_hand": {
        "id": "right_hand",
        "name": "Right Hand",
        "color": "#34d399",
        "specialty": "Orthopaedic Specialist",
        "summary": "Right palm, knuckles, thumb, and fingers supporting fine motor tasks and touch.",
        "organs": [
            {"id": "right_palm", "name": "Right Palm & Knuckles", "specialty": "Orthopaedic Specialist", "description": "Metacarpal bones, tendons, and nerves for grip and sensation.", "common_symptoms": ["Swelling", "Numbness", "Joint stiffness", "Rash"]},
            {"id": "right_fingers", "name": "Right Fingers & Thumb", "specialty": "Orthopaedic Specialist", "description": "Small joints and sensitive nerve endings used for precision touch.", "common_symptoms": ["Tingling", "Stiffness", "Cut/injury", "Color change"]},
        ],
    },
    "left_leg": {
        "id": "left_leg",
        "name": "Left Leg",
        "color": "#059669",
        "specialty": "Orthopaedic Specialist",
        "summary": "Includes the left hip, thigh, knee, shin, and calf.",
        "organs": [
            {"id": "left_hip", "name": "Left Hip", "specialty": "Orthopaedic Specialist", "description": "Weight-bearing joint connecting pelvis and thigh bone.", "common_symptoms": ["Hip pain", "Stiffness", "Difficulty walking"]},
            {"id": "left_thigh", "name": "Left Thigh", "specialty": "Orthopaedic Specialist", "description": "Femur bone and powerful quadriceps/hamstring muscles.", "common_symptoms": ["Muscle strain", "Cramp", "Tightness", "Swelling"]},
            {"id": "left_knee", "name": "Left Knee", "specialty": "Orthopaedic Specialist", "description": "Largest hinge joint stabilized by ligaments and cartilage.", "common_symptoms": ["Knee pain", "Swelling", "Clicking", "Stiffness"]},
            {"id": "left_calf", "name": "Left Shin & Calf", "specialty": "Orthopaedic Specialist", "description": "Lower leg bones and calf muscles driving walking and circulation.", "common_symptoms": ["Calf cramp", "Warmth/swelling", "Shin pain"]},
        ],
    },
    "right_leg": {
        "id": "right_leg",
        "name": "Right Leg",
        "color": "#059669",
        "specialty": "Orthopaedic Specialist",
        "summary": "Includes the right hip, thigh, knee, shin, and calf.",
        "organs": [
            {"id": "right_hip", "name": "Right Hip", "specialty": "Orthopaedic Specialist", "description": "Weight-bearing joint connecting pelvis and thigh bone.", "common_symptoms": ["Hip pain", "Stiffness", "Difficulty walking"]},
            {"id": "right_thigh", "name": "Right Thigh", "specialty": "Orthopaedic Specialist", "description": "Femur bone and powerful quadriceps/hamstring muscles.", "common_symptoms": ["Muscle strain", "Cramp", "Tightness", "Swelling"]},
            {"id": "right_knee", "name": "Right Knee", "specialty": "Orthopaedic Specialist", "description": "Largest hinge joint stabilized by ligaments and cartilage.", "common_symptoms": ["Knee pain", "Swelling", "Clicking", "Stiffness"]},
            {"id": "right_calf", "name": "Right Shin & Calf", "specialty": "Orthopaedic Specialist", "description": "Lower leg bones and calf muscles driving walking and circulation.", "common_symptoms": ["Calf cramp", "Warmth/swelling", "Shin pain"]},
        ],
    },
    "left_foot": {
        "id": "left_foot",
        "name": "Left Foot & Ankle",
        "color": "#2dd4bf",
        "specialty": "Orthopaedic Specialist",
        "summary": "Left ankle joint, heel, arch, and toes supporting balance and walking.",
        "organs": [
            {"id": "left_ankle", "name": "Left Ankle", "specialty": "Orthopaedic Specialist", "description": "Joint connecting leg and foot; commonly prone to sprains and swelling.", "common_symptoms": ["Sprain", "Swelling", "Instability", "Pain"]},
            {"id": "left_toes", "name": "Left Heel, Arch & Toes", "specialty": "Orthopaedic Specialist", "description": "Absorbs walking impact and supports posture.", "common_symptoms": ["Heel pain", "Numbness", "Swelling", "Toe pain"]},
        ],
    },
    "right_foot": {
        "id": "right_foot",
        "name": "Right Foot & Ankle",
        "color": "#2dd4bf",
        "specialty": "Orthopaedic Specialist",
        "summary": "Right ankle joint, heel, arch, and toes supporting balance and walking.",
        "organs": [
            {"id": "right_ankle", "name": "Right Ankle", "specialty": "Orthopaedic Specialist", "description": "Joint connecting leg and foot; commonly prone to sprains and swelling.", "common_symptoms": ["Sprain", "Swelling", "Instability", "Pain"]},
            {"id": "right_toes", "name": "Right Heel, Arch & Toes", "specialty": "Orthopaedic Specialist", "description": "Absorbs walking impact and supports posture.", "common_symptoms": ["Heel pain", "Numbness", "Swelling", "Toe pain"]},
        ],
    },
}


def get_region_and_organ(region_id: str, organ_id: str = "") -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    region = ANATOMY_REGIONS.get(region_id)
    if not region:
        return None, None
    organ = None
    if organ_id:
        organ = next((o for o in region["organs"] if o["id"] == organ_id), None)
    return region, organ
