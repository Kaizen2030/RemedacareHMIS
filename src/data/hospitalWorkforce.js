// Who works in a full hospital, and the departments they work in, modelled on large teaching and referral hospitals.
// Each job title belongs to a cadre; each cadre has a suggested access role (what the person can open in the system)
// and the body that registers them. Settings and HR pick a job title from here; the access role is filled in and can be changed.

const T = (access, body, titles) => ({ access, body, titles })

export const WORKFORCE = {
  'Doctors – medicine': T('Doctor', 'KMPDC', ['Consultant Physician', 'Internist', 'Cardiologist', 'Interventional Cardiologist', 'Electrophysiologist',
    'Gastroenterologist', 'Hepatologist', 'Nephrologist', 'Pulmonologist / Chest Physician', 'Endocrinologist', 'Diabetologist', 'Haematologist',
    'Rheumatologist', 'Infectious Diseases Physician', 'Neurologist', 'Stroke Physician', 'Geriatrician', 'Dermatologist', 'Medical Oncologist',
    'Clinical / Radiation Oncologist', 'Palliative Care Physician', 'Allergist / Immunologist', 'Clinical Geneticist', 'Sports Medicine Physician',
    'Occupational Medicine Physician', 'Family Physician', 'General Practitioner (GP)', 'Hospitalist', 'Psychiatrist', 'Child & Adolescent Psychiatrist',
    'Addiction Psychiatrist', 'Emergency Physician', 'Intensivist / Critical Care Physician', 'Pain Medicine Specialist', 'Rehabilitation Physician',
    'Nuclear Medicine Physician', 'Public Health Physician']),
  'Doctors – surgery & anaesthesia': T('Doctor', 'KMPDC', ['General Surgeon', 'Cardiothoracic Surgeon', 'Vascular Surgeon', 'Neurosurgeon', 'Orthopaedic Surgeon',
    'Spine Surgeon', 'Hand Surgeon', 'Trauma Surgeon', 'Plastic & Reconstructive Surgeon', 'Burns Surgeon', 'Paediatric Surgeon', 'Urologist',
    'ENT Surgeon (Otolaryngologist)', 'Head & Neck Surgeon', 'Oral & Maxillofacial Surgeon', 'Ophthalmologist', 'Vitreoretinal Surgeon',
    'Colorectal Surgeon', 'Hepatobiliary Surgeon', 'Transplant Surgeon', 'Breast Surgeon', 'Bariatric Surgeon', 'Endocrine Surgeon', 'Surgical Oncologist',
    'Anaesthesiologist', 'Cardiac Anaesthetist', 'Paediatric Anaesthetist', 'Obstetric Anaesthetist']),
  'Doctors – women & children': T('Doctor', 'KMPDC', ['Obstetrician & Gynaecologist', 'Maternal-Fetal Medicine Specialist', 'Fertility / IVF Specialist',
    'Gynaecological Oncologist', 'Urogynaecologist', 'Paediatrician', 'Neonatologist', 'Paediatric Cardiologist', 'Paediatric Neurologist',
    'Paediatric Nephrologist', 'Paediatric Haemato-Oncologist', 'Paediatric Intensivist', 'Developmental Paediatrician', 'Paediatric Endocrinologist']),
  'Doctors – diagnostics': T('Doctor', 'KMPDC', ['Radiologist', 'Interventional Radiologist', 'Neuroradiologist', 'Paediatric Radiologist',
    'Anatomical Pathologist', 'Histopathologist', 'Clinical Pathologist', 'Haematopathologist', 'Forensic Pathologist', 'Medical Microbiologist',
    'Chemical Pathologist']),
  'Doctors – grades & clinical officers': T('Doctor', 'KMPDC / COC', ['Medical Director', 'Medical Superintendent', 'Clinical Director', 'Head of Department',
    'Senior Consultant', 'Consultant', 'Senior Registrar', 'Registrar', 'Resident', 'Fellow', 'Senior Medical Officer', 'Medical Officer',
    'Medical Officer Intern', 'House Officer', 'Locum Doctor', 'Senior Clinical Officer', 'Clinical Officer', 'Clinical Officer Intern',
    'Clinical Officer – Anaesthesia', 'Clinical Officer – ENT', 'Clinical Officer – Ophthalmology', 'Clinical Officer – Orthopaedics',
    'Clinical Officer – Paediatrics', 'Clinical Officer – Reproductive Health', 'Clinical Officer – Dermatology', 'Clinical Officer – Psychiatry',
    'Physician Assistant', 'Medical Student (clerkship)']),
  'Dental': T('Doctor', 'KMPDC', ['Dental Officer', 'Dentist', 'Orthodontist', 'Periodontist', 'Endodontist', 'Prosthodontist', 'Paediatric Dentist',
    'Community Oral Health Officer', 'Dental Intern', ['Dental Hygienist', 'Allied Clinical'], ['Dental Technologist', 'Allied Clinical'], ['Dental Nurse / Assistant', 'Nurse']]),
  'Nursing & midwifery': T('Nurse', 'NCK', ['Director of Nursing', 'Chief Nursing Officer', 'Deputy Director of Nursing', 'Matron', 'Deputy Matron',
    'Nurse Manager', 'Ward Manager / Sister-in-charge', 'Charge Nurse', 'Senior Nursing Officer', 'Nursing Officer I', 'Nursing Officer II',
    'Nursing Officer III', 'Registered Nurse (RN)', 'Enrolled Nurse (EN)', 'Nurse Practitioner', 'Advanced Practice Nurse', 'Clinical Nurse Specialist',
    'Nurse Educator', 'Clinical Instructor', 'ICU Nurse', 'HDU Nurse', 'Neonatal ICU Nurse', 'Paediatric ICU Nurse', 'Cardiac Nurse', 'Cath Lab Nurse',
    'Emergency / Triage Nurse', 'Theatre Nurse (Scrub)', 'Circulating Nurse', 'Recovery Room (PACU) Nurse', 'Nurse Anaesthetist', 'Midwife',
    'Labour Ward Midwife', 'Antenatal / Postnatal Midwife', 'Paediatric Nurse', 'Psychiatric / Mental Health Nurse', 'Oncology / Chemotherapy Nurse',
    'Renal / Dialysis Nurse', 'Stoma Nurse', 'Wound Care Nurse', 'Diabetes Nurse Educator', 'Infection Prevention Nurse', 'Palliative Care Nurse',
    'Community Health Nurse', 'Occupational Health Nurse', 'Endoscopy Nurse', 'Burns Nurse', 'Orthopaedic Nurse', 'Ophthalmic Nurse', 'ENT Nurse',
    'HIV / CCC Nurse', 'Transplant Coordinator', 'Discharge Coordinator', 'Bed Manager', 'Healthcare Assistant', 'Patient Care Assistant',
    'Nursing Intern', 'Student Nurse']),
  'Pharmacy': T('Pharmacist', 'PPB', ['Director of Pharmacy / Chief Pharmacist', 'Deputy Chief Pharmacist', 'Pharmacy Manager', 'Senior Pharmacist',
    'Pharmacist', 'Clinical Pharmacist', 'Oncology Pharmacist', 'Paediatric Pharmacist', 'Critical Care Pharmacist', 'Antimicrobial Stewardship Pharmacist',
    'HIV / ART Pharmacist', 'Aseptic / Compounding Pharmacist', 'Radiopharmacist', 'Medicines Information Pharmacist', 'Pharmacovigilance Officer',
    'Procurement Pharmacist', 'Satellite Pharmacy In-charge', 'Ward Pharmacist', 'Outpatient Pharmacist', 'Inpatient Pharmacist', 'Theatre Pharmacist',
    'Emergency Pharmacist', 'Senior Pharmaceutical Technologist', 'Pharmaceutical Technologist', 'Pharmacy Technician', 'Pharmacy Assistant',
    'Pharmacy Store Keeper', 'Pharmacy Intern']),
  'Laboratory': T('Lab Technician', 'KMLTTB', ['Laboratory Manager', 'Chief Medical Laboratory Scientist', 'Laboratory Quality Manager', 'Biosafety Officer',
    'Medical Laboratory Scientist', 'Senior Medical Laboratory Technologist', 'Medical Laboratory Technologist', 'Medical Laboratory Technician',
    'Haematology Scientist', 'Clinical Chemistry Scientist', 'Microbiology Scientist', 'Molecular / PCR Scientist', 'Immunology & Serology Scientist',
    'Virology Scientist', 'Parasitology Technologist', 'Histotechnologist', 'Cytotechnologist', 'Cytogeneticist', 'TB Laboratory Technologist',
    'Point-of-care Testing Coordinator', 'Phlebotomist', 'Laboratory Assistant', 'Laboratory Intern', ['Specimen Reception Clerk', 'Receptionist']]),
  'Blood transfusion': T('Transfusion Officer', 'KMLTTB', ['Blood Bank In-charge', 'Blood Transfusion Scientist', 'Transfusion Officer',
    'Haemovigilance Officer', 'Blood Donor Recruiter', 'Donor Clinic Nurse', 'Blood Transfusion Intern']),
  'Imaging & radiotherapy': T('Radiographer', 'KRB', ['Imaging Manager', 'Chief Radiographer', 'Senior Radiographer', 'Radiographer', 'CT Radiographer',
    'MRI Radiographer', 'Mammographer', 'Interventional Radiographer', 'Sonographer', 'Echocardiographer', 'Vascular Sonographer',
    'Nuclear Medicine Technologist', 'Radiation Therapist', 'Medical Physicist', 'Dosimetrist', 'Radiation Protection Officer', 'PACS Administrator',
    'Imaging Assistant', 'Radiography Intern']),
  'Physiology & technical clinical': T('Allied Clinical', 'Varies', ['ECG Technician', 'Cardiac Physiologist', 'Cath Lab Technologist', 'Perfusionist',
    'Neurophysiology Technologist (EEG / EMG)', 'Sleep Technologist', 'Lung Function Technician', 'Endoscopy Technician', 'Dialysis Technician',
    'Respiratory Therapist', 'Theatre Technician / ODP', 'Anaesthetic Technician', 'Surgical Technologist', 'Plaster Technician',
    'Sterilisation Technician (CSSD)', 'CSSD Manager', 'Theatre Technology Intern']),
  'Therapy & rehabilitation': T('Allied Clinical', 'Varies', ['Head of Physiotherapy', 'Senior Physiotherapist', 'Physiotherapist', 'Physiotherapy Assistant',
    'Occupational Therapist', 'Speech & Language Therapist', 'Audiologist', 'Optometrist', 'Orthoptist', 'Orthotist / Prosthetist', 'Podiatrist',
    'Play Therapist', 'Art / Music Therapist', 'Physiotherapy Intern', 'Occupational Therapy Intern']),
  'Nutrition': T('Allied Clinical', 'KNDI', ['Chief Nutritionist', 'Clinical Dietitian', 'Clinical Nutritionist', 'Nutrition Officer', 'Lactation Consultant', 'Nutrition Intern']),
  'Mental health & social care': T('Allied Clinical', 'Varies', ['Clinical Psychologist', 'Counselling Psychologist', 'Counsellor', 'HIV Testing Counsellor',
    'Mental Health Counsellor', 'Addiction Counsellor', 'Genetic Counsellor', 'Medical Social Worker', 'Patient Advocate', 'Chaplain', 'Clinical Psychology Intern']),
  'Public & community health': T('Allied Clinical', 'Varies', ['Public Health Officer', 'Epidemiologist', 'Infection Prevention & Control Officer',
    'Health Promotion Officer', 'Community Health Officer', 'Community Health Worker (CHW)', 'Community Health Extension Worker (CHEW)',
    'Paramedic', 'Emergency Medical Technician (EMT)', 'Ambulance Nurse', 'Public Health Intern']),
  'Records & front office': T('Receptionist', null, ['Health Records & Information Manager', 'Health Records Officer', 'Clinical Coder (ICD)',
    'Registry Clerk', 'Admissions Clerk', 'Ward Clerk', 'Medical Secretary', 'Receptionist', 'Front Desk Officer', 'Customer Care Officer',
    'Patient Relations Officer', 'Call Centre Agent', 'Appointment Scheduler', 'Interpreter', 'Patient Navigator', 'Health Informatics Officer',
    'HMIS / Data Clerk', 'Health Records Intern']),
  'Finance & supply': T('Accountant', 'ICPAK / KISM', ['Chief Finance Officer', 'Finance Manager', 'Senior Accountant', 'Accountant', 'Accounts Assistant',
    'Revenue Manager', 'Billing Officer', 'Cashier', 'Claims Officer (SHA / Insurance)', 'Insurance Liaison Officer', 'Credit Controller',
    'Payroll Officer', 'Internal Auditor', 'Budget Officer', 'Procurement Manager', 'Procurement Officer', 'Supply Chain Manager', 'Stores Manager',
    'Storekeeper', 'Inventory Officer', 'Finance Intern', 'Procurement Intern']),
  'Human resources': T('HR', 'IHRM', ['HR Director', 'HR Manager', 'HR Officer', 'HR Assistant', 'Training & Development Officer', 'Recruitment Officer',
    'Occupational Health & Safety Officer', 'Staff Welfare Officer', 'HR Intern']),
  'Leadership & administration': T('Support Staff', null, [['Chief Executive Officer', 'Admin'], ['Hospital Director', 'Admin'], ['Deputy Director', 'Admin'],
    ['Chief Operating Officer', 'Admin'], ['Hospital Administrator', 'Admin'], 'Operations Manager', 'Quality Assurance Manager', 'Patient Safety Officer',
    'Risk Manager', 'Compliance Officer', 'Legal Officer', 'Company Secretary', 'Executive Assistant', 'Office Administrator', 'Public Relations Officer',
    'Marketing Officer', 'Business Development Officer', 'Data Analyst', 'Monitoring & Evaluation Officer', 'Research Coordinator',
    'Clinical Trials Coordinator', 'Administration Intern']),
  'ICT': T('Support Staff', null, ['ICT Manager', 'Systems Administrator', 'IT Support Officer', 'Network Engineer', 'Database Administrator',
    'Software Developer', 'Cyber Security Officer', 'CCTV Operator', 'ICT Intern']),
  'Biomedical & estates': T('Support Staff', 'EBK', ['Biomedical Engineer', 'Biomedical Technician', 'Clinical Engineer', 'Estates Manager',
    'Maintenance Supervisor', 'Electrician', 'Plumber', 'Carpenter', 'Mason', 'Welder', 'HVAC / Refrigeration Technician', 'Generator Technician',
    'Medical Gas Technician', 'Boiler Operator', 'Painter', 'Biomedical Engineering Intern']),
  'Hotel & support services': T('Support Staff', null, ['Housekeeping Manager', 'Housekeeper', 'Cleaner', 'Laundry Supervisor', 'Laundry Attendant',
    'Linen Keeper', 'Catering Manager', 'Chef', 'Cook', 'Kitchen Assistant', 'Ward Food Server', 'Security Manager', 'Security Officer', 'Guard',
    'Porter / Orderly', 'Patient Transporter', 'Transport Officer', 'Driver', 'Ambulance Driver', 'Gardener', 'Waste Management Officer',
    'Pest Control Officer']),
  'Mortuary': T('Mortuary Attendant', null, ['Mortuary Supervisor', 'Mortuary Attendant', 'Embalmer', 'Mortician']),
}

// The older staff categories (HR filters and the doctor / nurse lists elsewhere read role_category).
const CATEGORY = (cadre) => /^Doctors|^Dental/.test(cadre) ? 'Doctors & Clinical Officers' : /^Nursing/.test(cadre) ? 'Nursing' : cadre === 'Pharmacy' ? 'Pharmacy'
  : /Laboratory|Blood/.test(cadre) ? 'Laboratory' : /Imaging|Physiology|Therapy|Nutrition|Mental|Public/.test(cadre) ? 'Allied Health'
  : cadre === 'ICT' ? 'IT & Systems' : /Records|Finance|Human|Leadership/.test(cadre) ? 'Administration' : 'Support Services'

/** Every job title: { title, cadre, category, access, body }. */
export const JOB_TITLES = Object.entries(WORKFORCE).flatMap(([cadre, g]) => g.titles.map((t) => {
  const [title, access] = Array.isArray(t) ? t : [t, g.access]
  return { title, cadre, category: CATEGORY(cadre), access, body: g.body }
}))

const BY_TITLE = new Map(JOB_TITLES.map((j) => [j.title.toLowerCase(), j]))
/** The catalogue entry for a job title, or null. */
export const jobTitleInfo = (title) => BY_TITLE.get(String(title || '').trim().toLowerCase()) || null

/** Job titles matching a search (title or cadre), best first. */
export function searchJobTitles(q, limit = 40, prefer = []) {
  const s = String(q || '').trim().toLowerCase()
  const rank = (j) => { const i = prefer.indexOf(j.cadre); return i < 0 ? prefer.length : i }
  if (!s) return (prefer.length ? JOB_TITLES.filter((j) => prefer.includes(j.cadre)).sort((x, y) => rank(x) - rank(y)) : JOB_TITLES).slice(0, limit)
  const starts = [], has = []
  for (const j of JOB_TITLES) {
    const t = j.title.toLowerCase()
    if (t.startsWith(s) || t.split(/[\s/(–-]+/).some((w) => w.startsWith(s))) starts.push(j)
    else if (t.includes(s) || j.cadre.toLowerCase().includes(s)) has.push(j)
  }
  const byPrefer = (x, y) => rank(x) - rank(y)
  return [...starts.sort(byPrefer), ...has.sort(byPrefer)].slice(0, limit)
}

// ------------------------------------------------------------------ departments and their sections
const D = (type, units = []) => ({ type, units })

export const DEPARTMENT_CATALOGUE = {
  'Outpatient & emergency': {
    'OPD / Outpatient': D('clinical', ['Triage', 'Consultation rooms', 'Procedure room', 'Specialist clinics']),
    Emergency: D('clinical', ['Triage', 'Resuscitation', 'Majors', 'Minors', 'Observation', 'Paediatric emergency']),
    'Casualty / Trauma': D('clinical', ['Trauma bay', 'Plaster room', 'Dressing room']),
    'Ambulance & Pre-hospital': D('support', ['Dispatch', 'Fleet']),
  },
  Medicine: {
    'General Medicine': D('clinical', ['Male medical ward', 'Female medical ward', 'Medical clinic']),
    Cardiology: D('clinical', ['Cardiac clinic', 'Cath lab', 'Echo & ECG', 'Coronary care unit (CCU)']),
    Neurology: D('clinical', ['Neuro clinic', 'Stroke unit', 'EEG / EMG']),
    Nephrology: D('clinical', ['Renal clinic', 'Dialysis unit', 'Transplant follow-up']),
    Gastroenterology: D('clinical', ['GI clinic', 'Endoscopy unit', 'Liver clinic']),
    'Pulmonology / Chest': D('clinical', ['Chest clinic', 'Lung function lab', 'Bronchoscopy']),
    'Endocrinology & Diabetes': D('clinical', ['Diabetes clinic', 'Thyroid clinic', 'Diabetes education']),
    Haematology: D('clinical', ['Haematology clinic', 'Sickle cell clinic', 'Anticoagulation clinic']),
    Rheumatology: D('clinical', ['Rheumatology clinic', 'Infusion suite']),
    'Infectious Diseases': D('clinical', ['ID clinic', 'Isolation ward']),
    'HIV / CCC': D('clinical', ['ART clinic', 'PMTCT', 'HTS / VCT', 'Adolescent clinic']),
    'TB Clinic': D('clinical', ['DOTS', 'DR-TB']),
    Dermatology: D('clinical', ['Skin clinic', 'Phototherapy']),
    'Geriatrics': D('clinical', ['Elderly care ward', 'Memory clinic']),
    'Palliative Care': D('clinical', ['Palliative clinic', 'Hospice beds']),
    'Chronic Disease / NCD': D('clinical', ['Hypertension clinic', 'Diabetes clinic', 'Asthma / COPD clinic']),
  },
  Surgery: {
    Surgery: D('clinical', ['Male surgical ward', 'Female surgical ward', 'Surgical clinic']),
    'Theatre / Surgery': D('clinical', ['Main theatre', 'Day-case theatre', 'Obstetric theatre', 'Recovery (PACU)', 'Pre-op holding']),
    Orthopaedics: D('clinical', ['Orthopaedic ward', 'Fracture clinic', 'Plaster room']),
    Neurosurgery: D('clinical', ['Neurosurgical ward', 'Neurosurgery clinic']),
    'Cardiothoracic Surgery': D('clinical', ['Cardiac surgery ward', 'Cardiothoracic ICU']),
    Urology: D('clinical', ['Urology clinic', 'Lithotripsy', 'Urodynamics']),
    ENT: D('clinical', ['ENT clinic', 'Audiology booth']),
    'Eye Clinic': D('clinical', ['Eye clinic', 'Refraction', 'Eye theatre']),
    'Plastic & Burns': D('clinical', ['Burns unit', 'Plastic surgery clinic']),
    'Paediatric Surgery': D('clinical', ['Paediatric surgical ward']),
    Anaesthesia: D('clinical', ['Pre-anaesthetic clinic', 'Pain clinic']),
    Dental: D('clinical', ['Dental clinic', 'Orthodontics', 'Maxillofacial', 'Dental lab']),
  },
  'Women & children': {
    'Obstetrics & Gynaecology': D('clinical', ['Gynae ward', 'Gynae clinic', 'Colposcopy', 'Fertility clinic']),
    Maternity: D('clinical', ['Antenatal clinic', 'Labour ward', 'Postnatal ward', 'Family planning', 'Kangaroo mother care']),
    Paediatrics: D('clinical', ['Paediatric ward', 'Paediatric clinic', 'Well-baby / immunisation', 'Nutrition rehab']),
    'Newborn Unit (NBU / NICU)': D('clinical', ['NICU', 'Special care baby unit', 'Phototherapy']),
  },
  'Critical care': {
    'ICU / HDU': D('clinical', ['Adult ICU', 'HDU', 'Paediatric ICU', 'Cardiac ICU']),
    'Burns ICU': D('clinical'),
  },
  'Cancer care': {
    Oncology: D('clinical', ['Oncology clinic', 'Chemotherapy day unit', 'Radiotherapy', 'Oncology ward']),
  },
  'Mental health': {
    'Mental Health & Psychiatry': D('clinical', ['Psychiatric ward', 'Psychiatry clinic', 'Rehab / addiction unit', 'Child & adolescent']),
  },
  Diagnostics: {
    Laboratory: D('diagnostic', ['Specimen reception', 'Haematology', 'Clinical chemistry', 'Microbiology', 'Serology & immunology',
      'Molecular / PCR', 'Histopathology', 'Cytology', 'TB lab', 'Parasitology']),
    'Radiology & Imaging': D('diagnostic', ['X-ray', 'Ultrasound', 'CT', 'MRI', 'Mammography', 'Fluoroscopy', 'Interventional radiology', 'Nuclear medicine']),
    'Blood Bank': D('diagnostic', ['Donor clinic', 'Cross-match', 'Blood storage']),
    'Cardiac Diagnostics': D('diagnostic', ['ECG', 'Echo', 'Holter & ABPM', 'Stress test']),
    Endoscopy: D('diagnostic', ['Upper GI', 'Colonoscopy', 'Bronchoscopy']),
  },
  Pharmacy: {
    Pharmacy: D('pharmacy', ['Main pharmacy / bulk store', 'Outpatient pharmacy', 'Inpatient pharmacy', 'Emergency pharmacy', 'Theatre pharmacy',
      'Maternity pharmacy', 'Paediatric pharmacy', 'Oncology / chemo pharmacy', 'ART / CCC pharmacy', 'TB pharmacy', 'Aseptic / compounding unit',
      'Medicines information', 'Clinical pharmacy']),
  },
  'Allied health': {
    Physiotherapy: D('clinical', ['Gym', 'Hydrotherapy', 'Ward physiotherapy']),
    'Occupational Therapy': D('clinical'),
    'Speech & Language Therapy': D('clinical'),
    'Nutrition & Dietetics': D('clinical', ['Diet clinic', 'Therapeutic kitchen']),
    'Orthopaedic Technology': D('clinical', ['Orthotics', 'Prosthetics']),
    'Medical Social Work': D('support'),
    'Community Health': D('clinical', ['Outreach', 'School health', 'Home-based care']),
  },
  'Administration & finance': {
    Administration: D('admin', ['CEO office', 'Quality & patient safety', 'Legal', 'Public relations']),
    'Human Resources': D('admin', ['Recruitment', 'Training', 'Payroll', 'Staff welfare']),
    'Finance & Billing': D('admin', ['Cash office', 'Billing', 'Claims (SHA / insurance)', 'Credit control', 'Accounts']),
    'Procurement & Stores': D('admin', ['Procurement', 'General stores', 'Medical stores']),
    'Medical Records': D('admin', ['Registry', 'Coding', 'Archives']),
    'IT & Systems': D('admin', ['Helpdesk', 'Networks', 'HMIS']),
  },
  'Support services': {
    'Maintenance & Engineering': D('support', ['Workshop', 'Biomedical engineering', 'Power & generators', 'Plumbing', 'Medical gases']),
    'CSSD (Sterile Services)': D('support'),
    Housekeeping: D('support', ['Cleaning', 'Waste management']),
    Laundry: D('support'),
    'Kitchen / Catering': D('support', ['Main kitchen', 'Staff canteen']),
    Security: D('support'),
    Transport: D('support'),
    Mortuary: D('support', ['Cold room', 'Post-mortem room', 'Viewing']),
  },
}

/** Flat list: { name, group, type, units }. */
export const CATALOGUE_DEPARTMENTS = Object.entries(DEPARTMENT_CATALOGUE).flatMap(([group, list]) =>
  Object.entries(list).map(([name, d]) => ({ name, group, ...d })))

/** Common drug stock places for a hospital pharmacy: sub-pharmacies dispense prescriptions; the rest hold ward-style stock. */
export const PHARMACY_PLACES = [
  ['Outpatient pharmacy', 'satellite'], ['Inpatient pharmacy', 'satellite'], ['Emergency pharmacy', 'satellite'], ['Maternity pharmacy', 'satellite'],
  ['Paediatric pharmacy', 'satellite'], ['Oncology pharmacy', 'satellite'], ['ART / CCC pharmacy', 'satellite'], ['TB pharmacy', 'satellite'],
  ['Theatre', 'department'], ['Emergency', 'department'], ['ICU / HDU', 'department'], ['Maternity', 'department'], ['Newborn Unit (NBU / NICU)', 'department'],
  ['Dialysis unit', 'department'], ['Endoscopy', 'department'], ['Radiology & Imaging', 'department'], ['Dental', 'department'], ['Eye Clinic', 'department'],
]

// ------------------------------------------------------------------ levels and specialities
/** Career level, the same words in every profession. Interns and students included. */
export const STAFF_LEVELS = ['Student / attachment', 'Intern', 'Junior / officer III', 'Officer II', 'Officer I', 'Senior', 'Principal', 'Chief / head', 'Consultant / specialist', 'Locum', 'Volunteer']

const DOCTOR_SPECIALITIES = ['General practice', 'Internal medicine', 'Cardiology', 'Nephrology', 'Gastroenterology', 'Pulmonology', 'Endocrinology', 'Haematology',
  'Rheumatology', 'Infectious diseases', 'Neurology', 'Dermatology', 'Geriatrics', 'Oncology', 'Palliative care', 'Psychiatry', 'Emergency medicine', 'Critical care',
  'General surgery', 'Orthopaedics', 'Neurosurgery', 'Cardiothoracic surgery', 'Urology', 'ENT', 'Ophthalmology', 'Plastic surgery', 'Paediatric surgery',
  'Anaesthesia', 'Obstetrics & gynaecology', 'Paediatrics', 'Neonatology', 'Radiology', 'Pathology', 'Microbiology', 'Family medicine', 'Public health', 'Dentistry']
const NURSING_SPECIALITIES = ['General nursing', 'Midwifery', 'Critical care / ICU', 'Neonatal', 'Paediatric', 'Theatre / perioperative', 'Emergency & trauma',
  'Renal / dialysis', 'Oncology', 'Mental health', 'Community health', 'Palliative care', 'Infection prevention', 'Orthopaedic', 'Ophthalmic', 'ENT', 'Cardiac',
  'Burns & wound care', 'Diabetes', 'HIV care', 'Nurse anaesthesia', 'Nursing education', 'Nursing management']
export const SPECIALITIES = {
  'Doctors – medicine': DOCTOR_SPECIALITIES, 'Doctors – surgery & anaesthesia': DOCTOR_SPECIALITIES, 'Doctors – women & children': DOCTOR_SPECIALITIES,
  'Doctors – diagnostics': DOCTOR_SPECIALITIES, 'Doctors – grades & clinical officers': DOCTOR_SPECIALITIES,
  Dental: ['General dentistry', 'Orthodontics', 'Periodontics', 'Endodontics', 'Prosthodontics', 'Oral surgery', 'Paediatric dentistry', 'Community oral health'],
  'Nursing & midwifery': NURSING_SPECIALITIES,
  Pharmacy: ['Dispensing (outpatient)', 'Inpatient / ward pharmacy', 'Clinical pharmacy', 'Oncology', 'Paediatrics', 'Critical care', 'Antimicrobial stewardship',
    'HIV / ART', 'TB', 'Aseptic compounding', 'Radiopharmacy', 'Medicines information', 'Pharmacovigilance', 'Procurement & supply', 'Stores'],
  Laboratory: ['Haematology', 'Clinical chemistry', 'Microbiology', 'Serology & immunology', 'Molecular / PCR', 'Histopathology', 'Cytology', 'Parasitology', 'TB',
    'Virology', 'Blood transfusion', 'Phlebotomy', 'Quality assurance'],
  'Blood transfusion': ['Donor recruitment', 'Donor clinic', 'Cross-match', 'Component preparation', 'Haemovigilance'],
  'Imaging & radiotherapy': ['General X-ray', 'Ultrasound', 'CT', 'MRI', 'Mammography', 'Fluoroscopy', 'Interventional', 'Nuclear medicine', 'Radiotherapy',
    'Echocardiography', 'Medical physics', 'Radiation protection'],
  'Physiology & technical clinical': ['ECG / cardiac physiology', 'Cath lab', 'Perfusion', 'Neurophysiology', 'Sleep studies', 'Lung function', 'Endoscopy',
    'Dialysis', 'Respiratory therapy', 'Theatre / anaesthetic', 'Orthopaedic / plaster', 'Sterile services'],
  'Therapy & rehabilitation': ['Musculoskeletal physiotherapy', 'Neuro physiotherapy', 'Cardio-respiratory physiotherapy', 'Paediatric physiotherapy',
    'Sports physiotherapy', 'Occupational therapy', 'Speech & language', 'Audiology', 'Optometry', 'Orthotics & prosthetics', 'Podiatry'],
  Nutrition: ['Clinical nutrition', 'Paediatric nutrition', 'Renal nutrition', 'Oncology nutrition', 'Diabetes', 'Community nutrition', 'Food service'],
  'Mental health & social care': ['Clinical psychology', 'Counselling', 'HIV testing & counselling', 'Addiction', 'Child & adolescent', 'Social work', 'Spiritual care'],
  'Public & community health': ['Disease surveillance', 'Infection prevention', 'Health promotion', 'Community outreach', 'Pre-hospital / ambulance', 'Environmental health'],
  'Records & front office': ['Registration', 'Medical records', 'Clinical coding', 'Admissions', 'Customer care', 'Health information systems'],
  'Finance & supply': ['Cash office', 'Billing', 'SHA / insurance claims', 'Credit control', 'Accounts', 'Payroll', 'Audit', 'Procurement', 'Stores'],
  'Human resources': ['Recruitment', 'Training', 'Staff welfare', 'Occupational health & safety', 'Payroll & benefits'],
  'Leadership & administration': ['Management', 'Quality & patient safety', 'Legal & compliance', 'Communications', 'Research', 'Monitoring & evaluation'],
  ICT: ['Helpdesk', 'Networks', 'Systems', 'Software', 'Security', 'HMIS'],
  'Biomedical & estates': ['Biomedical equipment', 'Electrical', 'Plumbing', 'Mechanical / HVAC', 'Power & generators', 'Medical gases', 'Building works'],
  'Hotel & support services': ['Housekeeping', 'Laundry', 'Catering', 'Security', 'Portering', 'Transport', 'Grounds', 'Waste management'],
  Mortuary: ['Body care', 'Embalming', 'Post-mortem assistance', 'Records & release'],
}
/** Specialities offered for a job title (by its cadre). */
export const specialitiesFor = (title) => SPECIALITIES[jobTitleInfo(title)?.cadre] || []

/** Sections of a department: the ones the hospital saved, else the standard ones. */
export function sectionsFor(department, saved = []) {
  if (Array.isArray(saved) && saved.length) return saved
  const d = CATALOGUE_DEPARTMENTS.find((x) => x.name.toLowerCase() === String(department || '').trim().toLowerCase())
  return d?.units || []
}

// Which professions work in which kind of department: these titles are listed first when a department is chosen.
const DOCTORS = ['Doctors – grades & clinical officers', 'Doctors – medicine', 'Doctors – surgery & anaesthesia', 'Doctors – women & children']
const DEPT_CADRES = [
  [/pharm/i, ['Pharmacy']],
  [/lab/i, ['Laboratory', 'Doctors – diagnostics']],
  [/blood/i, ['Blood transfusion', 'Laboratory']],
  [/radiol|imaging|x-?ray/i, ['Imaging & radiotherapy', 'Doctors – diagnostics']],
  [/cardiac diag|endoscop|dialysis|cssd|steril/i, ['Physiology & technical clinical', 'Nursing & midwifery']],
  [/theatre|anaesth/i, ['Doctors – surgery & anaesthesia', 'Nursing & midwifery', 'Physiology & technical clinical']],
  [/matern|obstet|gyna|paed|newborn|nicu|nbu/i, ['Doctors – women & children', 'Nursing & midwifery', 'Doctors – grades & clinical officers']],
  [/dental/i, ['Dental']],
  [/physio|occupational|speech|orthop.*tech|eye|optom/i, ['Therapy & rehabilitation']],
  [/nutri|diet|kitchen|cater/i, ['Nutrition', 'Hotel & support services']],
  [/mental|psych|social/i, ['Mental health & social care', 'Doctors – medicine', 'Nursing & midwifery']],
  [/community|public|ambulance|pre-hospital/i, ['Public & community health']],
  [/record|registry|reception/i, ['Records & front office']],
  [/financ|billing|account|procure|store/i, ['Finance & supply']],
  [/human|\bhr\b/i, ['Human resources']],
  [/\bit\b|ict|system/i, ['ICT']],
  [/mainten|engineer|biomed/i, ['Biomedical & estates']],
  [/housekeep|laundry|security|transport/i, ['Hotel & support services']],
  [/mortuary|morgue/i, ['Mortuary']],
  [/admin/i, ['Leadership & administration']],
  [/surg|ortho|\bent\b|urol|neurosurg|plastic|burn/i, ['Doctors – surgery & anaesthesia', 'Nursing & midwifery', 'Doctors – grades & clinical officers']],
]
/** Cadres that belong in a department, most relevant first (clinical departments: doctors and nurses). */
export function cadresFor(department) {
  const hit = DEPT_CADRES.find(([re]) => re.test(String(department || '')))
  if (hit) return hit[1]
  return department ? [...DOCTORS, 'Nursing & midwifery'] : []
}

/** Access roles a person can be given (what they can open), with a few words on each. */
export const ACCESS_ROLES = ['Admin', 'Doctor', 'Nurse', 'Pharmacist', 'Lab Technician', 'Radiographer', 'Allied Clinical', 'Transfusion Officer', 'Receptionist', 'Accountant', 'HR', 'Mortuary Attendant', 'Support Staff']
export const ACCESS_HINTS = {
  Admin: 'Everything', Doctor: 'Patients, consultation, orders, prescribing', Nurse: 'Wards, vitals, drugs given', Pharmacist: 'Pharmacy, stock, dispensing',
  'Lab Technician': 'Laboratory, results', Radiographer: 'Imaging worklist and reports', 'Allied Clinical': 'Patients, vitals, therapy notes',
  'Transfusion Officer': 'Blood bank', Receptionist: 'Registration, billing desk', Accountant: 'Billing, claims, payroll', HR: 'Staff, rosters, leave',
  'Mortuary Attendant': 'Mortuary', 'Support Staff': 'No patient records',
}
export const REGISTRATION_BODIES = {
  KMPDC: 'Kenya Medical Practitioners & Dentists Council', 'KMPDC / COC': 'KMPDC / Clinical Officers Council', NCK: 'Nursing Council of Kenya',
  PPB: 'Pharmacy & Poisons Board', KMLTTB: 'Kenya Medical Laboratory Technicians & Technologists Board', KRB: 'Kenya Radiographers Board',
  KNDI: 'Kenya Nutritionists & Dieticians Institute', IHRM: 'Institute of Human Resource Management', 'ICPAK / KISM': 'ICPAK / Kenya Institute of Supplies Management',
  EBK: 'Engineers Board of Kenya', Varies: 'Varies by profession',
}
/** "NCK — Nursing Council of Kenya" for a job title, or ''. */
export function registrationBodyFor(title) {
  const b = jobTitleInfo(title)?.body
  return b ? `${b} — ${REGISTRATION_BODIES[b] || b}` : ''
}
