// Standard drug lists for each kind of pharmacy or department stock point, from the Kenya Essential Medicines List and
// what Kenyan hospital units keep. "keep" is the level the unit holds (its par level): when stock falls below it the
// unit asks the main pharmacy for the rest. Each line names the medicine and the words used to find it in the hospital's
// own Drug Inventory (any one set of words found in the drug or generic name is a match). The chief pharmacist can
// change the levels or add and remove drugs after loading a list.

const L = (name, keep, ...find) => ({ name, keep, find: find.length ? find : [name] })

const FLUIDS = [
  L('Sodium chloride 0.9%', 30, 'sodium chloride 0.9', 'normal saline', 'sodium chloride'),
  L("Ringer's lactate", 20, 'ringer', 'hartmann'),
  L('Dextrose 5%', 10, 'dextrose 5', 'glucose 5'),
  L('Water for injection', 50, 'water for injection', 'sterile water'),
]

export const PHARMACY_LISTS = {
  emergency: {
    label: 'Emergency / casualty',
    items: [
      ...FLUIDS,
      L('Dextrose 10%', 10, 'dextrose 10', 'glucose 10'),
      L('Dextrose 50%', 10, 'dextrose 50', 'glucose 50'),
      L('Adrenaline 1 mg/mL', 20, 'adrenaline', 'epinephrine'),
      L('Atropine 1 mg', 10, 'atropine'),
      L('Amiodarone injection', 5, 'amiodarone'),
      L('Hydrocortisone 100 mg', 10, 'hydrocortisone -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel'),
      L('Chlorpheniramine injection', 10, 'chlorphen'),
      L('Diazepam injection', 10, 'diazepam injection', 'diazepam -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel'),
      L('Midazolam', 10, 'midazolam'),
      L('Phenobarbital', 10, 'phenobarb'),
      L('Salbutamol nebules', 20, 'salbutamol'),
      L('Ipratropium nebules', 10, 'ipratropium'),
      L('Ceftriaxone 1 g', 20, 'ceftriaxone'),
      L('Metronidazole IV', 10, 'metronidazole infusion', 'metronidazole iv', 'metronidazole -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel -200 -400'),
      L('Artesunate injection', 10, 'artesunate'),
      L('Paracetamol IV', 10, 'paracetamol infusion', 'paracetamol iv', 'paracetamol injection', 'paracetamol 1g/100ml'),
      L('Diclofenac injection', 20, 'diclofenac injection', 'diclofenac -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel -50mg -sr -retard'),
      L('Tramadol injection', 10, 'tramadol'),
      L('Morphine injection', 10, 'morphine'),
      L('Furosemide injection', 10, 'furosemide injection', 'furosemide -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel', 'frusemide -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel'),
      L('Soluble insulin (Actrapid)', 5, 'soluble insulin', 'actrapid', 'regular insulin', 'insulin -mixtard -insulatard -isophane -nph -glargine -lantus -premix -30/70'),
      L('Potassium chloride injection', 10, 'potassium chloride'),
      L('Magnesium sulphate', 10, 'magnesium sulphate', 'magnesium sulfate'),
      L('Calcium gluconate', 10, 'calcium gluconate'),
      L('Sodium bicarbonate 8.4%', 5, 'sodium bicarbonate', 'bicarbonate'),
      L('Aspirin 300 mg', 30, 'aspirin'),
      L('Clopidogrel', 30, 'clopidogrel'),
      L('Glyceryl trinitrate', 10, 'glyceryl trinitrate', 'nitroglycerin', 'gtn'),
      L('Ondansetron', 10, 'ondansetron'),
      L('Metoclopramide', 10, 'metoclopramide'),
      L('Omeprazole / pantoprazole IV', 10, 'pantoprazole', 'omeprazole', 'esomeprazole'),
      L('Tranexamic acid', 10, 'tranexamic'),
      L('Naloxone', 5, 'naloxone'),
      L('Activated charcoal', 5, 'charcoal'),
      L('Tetanus toxoid', 10, 'tetanus'),
      L('Lidocaine 2%', 10, 'lidocaine', 'lignocaine', 'xylocaine'),
    ],
  },
  icu: {
    label: 'ICU / HDU',
    items: [
      ...FLUIDS,
      L('Dextrose 10%', 10, 'dextrose 10', 'glucose 10'),
      L('Dextrose 50%', 10, 'dextrose 50', 'glucose 50'),
      L('Noradrenaline', 10, 'noradrenaline', 'norepinephrine'),
      L('Adrenaline 1 mg/mL', 10, 'adrenaline', 'epinephrine'),
      L('Dobutamine', 5, 'dobutamine'),
      L('Atropine 1 mg', 10, 'atropine'),
      L('Amiodarone injection', 5, 'amiodarone'),
      L('Soluble insulin (Actrapid)', 10, 'soluble insulin', 'actrapid', 'regular insulin', 'insulin -mixtard -insulatard -isophane -nph -glargine -lantus -premix -30/70'),
      L('Potassium chloride injection', 20, 'potassium chloride'),
      L('Magnesium sulphate', 10, 'magnesium sulphate', 'magnesium sulfate'),
      L('Calcium gluconate', 10, 'calcium gluconate'),
      L('Sodium bicarbonate 8.4%', 10, 'sodium bicarbonate', 'bicarbonate'),
      L('Heparin', 10, 'heparin'),
      L('Enoxaparin', 10, 'enoxaparin', 'clexane'),
      L('Midazolam', 10, 'midazolam'),
      L('Propofol', 10, 'propofol'),
      L('Fentanyl', 10, 'fentanyl'),
      L('Morphine injection', 10, 'morphine'),
      L('Ketamine', 5, 'ketamine'),
      L('Suxamethonium', 5, 'suxamethonium', 'succinylcholine'),
      L('Rocuronium / atracurium', 5, 'rocuronium', 'atracurium', 'vecuronium'),
      L('Furosemide injection', 20, 'furosemide injection', 'furosemide -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel', 'frusemide -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel'),
      L('Omeprazole / pantoprazole IV', 10, 'pantoprazole', 'omeprazole', 'esomeprazole'),
      L('Hydrocortisone 100 mg', 10, 'hydrocortisone -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel'),
      L('Meropenem', 10, 'meropenem'),
      L('Piperacillin-tazobactam', 10, 'piperacillin', 'tazocin'),
      L('Vancomycin', 10, 'vancomycin'),
      L('Ceftriaxone 1 g', 20, 'ceftriaxone'),
      L('Metronidazole IV', 10, 'metronidazole infusion', 'metronidazole iv', 'metronidazole -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel -200 -400'),
      L('Paracetamol IV', 20, 'paracetamol infusion', 'paracetamol iv', 'paracetamol injection', 'paracetamol 1g/100ml'),
      L('Human albumin', 2, 'albumin'),
      L('Chlorhexidine mouthwash', 5, 'chlorhexidine'),
    ],
  },
  maternity: {
    label: 'Maternity / labour ward',
    items: [
      L('Oxytocin 10 IU', 50, 'oxytocin', 'syntocinon'),
      L('Misoprostol', 30, 'misoprostol'),
      L('Ergometrine', 10, 'ergometrine', 'ergonovine'),
      L('Magnesium sulphate', 20, 'magnesium sulphate', 'magnesium sulfate'),
      L('Calcium gluconate', 10, 'calcium gluconate'),
      L('Nifedipine', 30, 'nifedipine'),
      L('Labetalol', 10, 'labetalol'),
      L('Methyldopa', 60, 'methyldopa'),
      L('Hydralazine', 5, 'hydralazine'),
      L('Dexamethasone injection', 10, 'dexamethasone'),
      L('Tranexamic acid', 10, 'tranexamic'),
      L('Ferrous + folic acid (IFAS)', 100, 'ferrous', 'iron'),
      L('Folic acid', 100, 'folic'),
      L('Ceftriaxone 1 g', 10, 'ceftriaxone'),
      L('Metronidazole', 10, 'metronidazole'),
      L('Ampicillin', 10, 'ampicillin'),
      L('Gentamicin', 10, 'gentamicin'),
      L('Amoxicillin', 100, 'amoxicillin'),
      L('Paracetamol', 100, 'paracetamol'),
      L('Diclofenac', 20, 'diclofenac'),
      L('Lidocaine 2%', 10, 'lidocaine', 'lignocaine', 'xylocaine'),
      L('Vitamin K (phytomenadione)', 20, 'phytomenadione', 'vitamin k'),
      L('Tetracycline eye ointment', 20, 'tetracycline eye', 'tetracycline -tab -tablet -capsule -capsules'),
      L('Chlorhexidine gel (cord care)', 10, 'chlorhexidine'),
      L('Soluble insulin (Actrapid)', 5, 'soluble insulin', 'actrapid', 'insulin -mixtard -insulatard -isophane -nph -glargine -lantus -premix -30/70'),
      L('Sodium chloride 0.9%', 20, 'sodium chloride 0.9', 'normal saline', 'sodium chloride'),
      L("Ringer's lactate", 20, 'ringer', 'hartmann'),
      L('Water for injection', 30, 'water for injection', 'sterile water'),
    ],
  },
  theatre: {
    label: 'Theatre',
    items: [
      ...FLUIDS,
      L('Propofol', 20, 'propofol'),
      L('Ketamine', 10, 'ketamine'),
      L('Thiopental', 5, 'thiopent'),
      L('Suxamethonium', 10, 'suxamethonium', 'succinylcholine'),
      L('Rocuronium / atracurium', 10, 'rocuronium', 'atracurium', 'vecuronium'),
      L('Neostigmine', 10, 'neostigmine'),
      L('Atropine 1 mg', 10, 'atropine'),
      L('Fentanyl', 10, 'fentanyl'),
      L('Morphine injection', 10, 'morphine'),
      L('Pethidine', 10, 'pethidine'),
      L('Bupivacaine (spinal)', 20, 'bupivacaine', 'marcaine'),
      L('Lidocaine 2%', 20, 'lidocaine', 'lignocaine', 'xylocaine'),
      L('Ephedrine', 10, 'ephedrine'),
      L('Adrenaline 1 mg/mL', 10, 'adrenaline', 'epinephrine'),
      L('Ondansetron', 10, 'ondansetron'),
      L('Dexamethasone injection', 10, 'dexamethasone'),
      L('Metoclopramide', 10, 'metoclopramide'),
      L('Hydrocortisone 100 mg', 5, 'hydrocortisone -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel'),
      L('Cefazolin', 20, 'cefazolin'),
      L('Ceftriaxone 1 g', 20, 'ceftriaxone'),
      L('Metronidazole IV', 10, 'metronidazole infusion', 'metronidazole iv', 'metronidazole -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel -200 -400'),
      L('Gentamicin', 10, 'gentamicin'),
      L('Paracetamol IV', 20, 'paracetamol infusion', 'paracetamol iv', 'paracetamol injection', 'paracetamol 1g/100ml'),
      L('Diclofenac injection', 20, 'diclofenac injection', 'diclofenac -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel -50mg -sr -retard'),
      L('Tramadol injection', 10, 'tramadol'),
      L('Tranexamic acid', 10, 'tranexamic'),
      L('Oxytocin 10 IU', 20, 'oxytocin', 'syntocinon'),
      L('Heparin', 5, 'heparin'),
      L('Povidone iodine', 10, 'povidone', 'iodine'),
      L('Chlorhexidine', 10, 'chlorhexidine'),
    ],
  },
  paediatric: {
    label: 'Paediatrics / newborn unit',
    items: [
      L('Paracetamol syrup', 20, 'paracetamol syrup', 'paracetamol susp', 'paracetamol'),
      L('Amoxicillin dispersible / syrup', 20, 'amoxicillin dispersible', 'amoxicillin syrup', 'amoxicillin susp', 'amoxicillin'),
      L('ORS sachets', 50, 'oral rehydration', 'ors'),
      L('Zinc 20 mg', 50, 'zinc'),
      L('Benzylpenicillin', 10, 'benzylpenicillin', 'crystalline penicillin', 'penicillin'),
      L('Ampicillin', 10, 'ampicillin'),
      L('Gentamicin', 10, 'gentamicin'),
      L('Ceftriaxone 1 g', 10, 'ceftriaxone'),
      L('Artesunate injection', 10, 'artesunate'),
      L('Artemether-lumefantrine', 20, 'artemether', 'lumefantrine', 'coartem'),
      L('Dextrose 10%', 20, 'dextrose 10', 'glucose 10'),
      L('Vitamin K (phytomenadione)', 10, 'phytomenadione', 'vitamin k'),
      L('Caffeine citrate', 5, 'caffeine'),
      L('Phenobarbital', 10, 'phenobarb'),
      L('Diazepam', 10, 'diazepam'),
      L('Salbutamol nebules', 10, 'salbutamol'),
      L('Prednisolone', 10, 'prednisolone'),
      L('Cotrimoxazole syrup', 10, 'cotrimoxazole', 'co-trimoxazole', 'septrin'),
      L('Albendazole', 20, 'albendazole'),
      L('Vitamin A', 20, 'vitamin a', 'retinol'),
      L('Ferrous syrup', 10, 'ferrous', 'iron'),
      L('Tetracycline eye ointment', 10, 'tetracycline eye', 'tetracycline -tab -tablet -capsule -capsules'),
      L('Chlorhexidine gel (cord care)', 10, 'chlorhexidine'),
      L('Sodium chloride 0.9%', 10, 'sodium chloride 0.9', 'normal saline', 'sodium chloride'),
      L('Water for injection', 30, 'water for injection', 'sterile water'),
    ],
  },
  outpatient: {
    label: 'Outpatient (OPD)',
    items: [
      L('Paracetamol 500 mg', 300, 'paracetamol'),
      L('Ibuprofen', 200, 'ibuprofen'),
      L('Diclofenac', 100, 'diclofenac'),
      L('Amoxicillin 500 mg', 200, 'amoxicillin'),
      L('Amoxicillin-clavulanate', 100, 'clavulan', 'augmentin'),
      L('Azithromycin', 100, 'azithromycin'),
      L('Ciprofloxacin', 100, 'ciprofloxacin'),
      L('Doxycycline', 100, 'doxycycline'),
      L('Metronidazole 400 mg', 200, 'metronidazole'),
      L('Cotrimoxazole', 200, 'cotrimoxazole', 'co-trimoxazole', 'septrin'),
      L('Flucloxacillin', 100, 'flucloxacillin'),
      L('Nitrofurantoin', 60, 'nitrofurantoin'),
      L('Artemether-lumefantrine', 60, 'artemether', 'lumefantrine', 'coartem'),
      L('Albendazole', 50, 'albendazole'),
      L('ORS sachets', 50, 'oral rehydration', 'ors'),
      L('Zinc 20 mg', 50, 'zinc'),
      L('Omeprazole', 100, 'omeprazole', 'esomeprazole'),
      L('Antacid', 50, 'magnesium trisilicate', 'antacid', 'relcer', 'gaviscon'),
      L('Cetirizine', 100, 'cetirizine', 'loratadine'),
      L('Chlorpheniramine', 100, 'chlorphen'),
      L('Salbutamol inhaler', 20, 'salbutamol'),
      L('Beclomethasone inhaler', 10, 'beclomet', 'budesonide'),
      L('Prednisolone', 100, 'prednisolone'),
      L('Metformin', 300, 'metformin'),
      L('Gliclazide / glibenclamide', 100, 'gliclazide', 'glibenclamide'),
      L('Insulin (premixed / NPH)', 10, 'mixtard', 'insulatard', 'isophane', 'insulin'),
      L('Amlodipine', 300, 'amlodipine'),
      L('Nifedipine', 100, 'nifedipine'),
      L('Enalapril / losartan', 200, 'enalapril', 'losartan'),
      L('Hydrochlorothiazide', 200, 'hydrochlorothiazide'),
      L('Atenolol', 100, 'atenolol'),
      L('Atorvastatin', 200, 'atorvastatin'),
      L('Aspirin 75 mg', 100, 'aspirin'),
      L('Ferrous sulphate', 100, 'ferrous', 'iron'),
      L('Folic acid', 100, 'folic'),
      L('Clotrimazole cream', 30, 'clotrimazole'),
      L('Fluconazole', 50, 'fluconazole'),
      L('Hydrocortisone cream', 20, 'hydrocortisone cream', 'hydrocortisone ointment'),
      L('Carbamazepine', 60, 'carbamazepine'),
      L('Tetracycline eye ointment', 20, 'tetracycline eye', 'tetracycline -tab -tablet -capsule -capsules'),
    ],
  },
  ward: {
    label: 'Medical / surgical ward',
    items: [
      ...FLUIDS,
      L('Dextrose 50%', 5, 'dextrose 50', 'glucose 50'),
      L('Ceftriaxone 1 g', 30, 'ceftriaxone'),
      L('Metronidazole IV', 20, 'metronidazole infusion', 'metronidazole iv', 'metronidazole -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel -200 -400'),
      L('Gentamicin', 10, 'gentamicin'),
      L('Benzylpenicillin', 10, 'benzylpenicillin', 'crystalline penicillin', 'penicillin'),
      L('Flucloxacillin', 20, 'flucloxacillin'),
      L('Paracetamol 500 mg', 200, 'paracetamol'),
      L('Paracetamol IV', 20, 'paracetamol infusion', 'paracetamol iv', 'paracetamol injection'),
      L('Diclofenac injection', 20, 'diclofenac injection', 'diclofenac -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel -50mg -sr -retard'),
      L('Tramadol', 20, 'tramadol'),
      L('Morphine injection', 10, 'morphine'),
      L('Omeprazole', 60, 'omeprazole', 'esomeprazole'),
      L('Pantoprazole IV', 10, 'pantoprazole'),
      L('Metoclopramide', 10, 'metoclopramide'),
      L('Ondansetron', 10, 'ondansetron'),
      L('Furosemide', 30, 'furosemide', 'frusemide'),
      L('Enoxaparin', 10, 'enoxaparin', 'clexane'),
      L('Heparin', 5, 'heparin'),
      L('Soluble insulin (Actrapid)', 10, 'soluble insulin', 'actrapid', 'regular insulin', 'insulin -mixtard -insulatard -isophane -nph -glargine -lantus -premix -30/70'),
      L('Insulin (premixed / NPH)', 5, 'mixtard', 'insulatard', 'isophane'),
      L('Potassium chloride injection', 10, 'potassium chloride'),
      L('Hydrocortisone 100 mg', 10, 'hydrocortisone -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel'),
      L('Salbutamol nebules', 10, 'salbutamol'),
      L('Amlodipine', 60, 'amlodipine'),
      L('Enalapril / losartan', 60, 'enalapril', 'losartan'),
      L('Metformin', 60, 'metformin'),
      L('Lactulose', 5, 'lactulose'),
      L('Bisacodyl', 30, 'bisacodyl'),
      L('Chlorhexidine', 5, 'chlorhexidine'),
    ],
  },
  oncology: {
    label: 'Oncology',
    items: [
      L('Ondansetron', 30, 'ondansetron'),
      L('Granisetron', 10, 'granisetron'),
      L('Dexamethasone', 30, 'dexamethasone'),
      L('Metoclopramide', 20, 'metoclopramide'),
      L('Allopurinol', 60, 'allopurinol'),
      L('Filgrastim', 5, 'filgrastim', 'g-csf'),
      L('Morphine', 20, 'morphine'),
      L('Paracetamol', 100, 'paracetamol'),
      L('Omeprazole', 60, 'omeprazole', 'esomeprazole'),
      L('Mesna', 10, 'mesna'),
      L('Calcium folinate', 10, 'folinate', 'leucovorin'),
      L('Cyclophosphamide', 5, 'cyclophosphamide'),
      L('Doxorubicin', 5, 'doxorubicin'),
      L('Cisplatin', 5, 'cisplatin'),
      L('Carboplatin', 5, 'carboplatin'),
      L('Paclitaxel', 5, 'paclitaxel'),
      L('Fluorouracil', 5, 'fluorouracil', '5-fu'),
      L('Methotrexate', 5, 'methotrexate'),
      L('Tamoxifen', 60, 'tamoxifen'),
      L('Letrozole / anastrozole', 30, 'letrozole', 'anastrozole'),
      L('Capecitabine', 30, 'capecitabine'),
      L('Sodium chloride 0.9%', 30, 'sodium chloride 0.9', 'normal saline', 'sodium chloride'),
      L('Dextrose 5%', 10, 'dextrose 5', 'glucose 5'),
    ],
  },
  art: {
    label: 'ART / CCC (HIV clinic)',
    items: [
      L('Tenofovir/lamivudine/dolutegravir (TLD)', 300, 'dolutegravir lamivudine tenofovir', 'tld', 'tenofovir'),
      L('Dolutegravir 50 mg', 60, 'dolutegravir'),
      L('Abacavir/lamivudine', 60, 'abacavir'),
      L('Zidovudine/lamivudine', 30, 'zidovudine'),
      L('Lopinavir/ritonavir', 60, 'lopinavir'),
      L('Atazanavir/ritonavir', 60, 'atazanavir'),
      L('Efavirenz', 30, 'efavirenz'),
      L('Nevirapine syrup', 10, 'nevirapine'),
      L('Cotrimoxazole 960 mg', 200, 'cotrimoxazole', 'co-trimoxazole', 'septrin'),
      L('Isoniazid (TPT)', 100, 'isoniazid'),
      L('Pyridoxine', 100, 'pyridoxine', 'vitamin b6'),
      L('Fluconazole', 60, 'fluconazole'),
    ],
  },
  tb: {
    label: 'TB clinic',
    items: [
      L('RHZE (adult intensive phase)', 300, 'rhze', 'ethambutol isoniazid pyrazinamide rifampicin'),
      L('RH (adult continuation)', 300, 'isoniazid rifampicin', 'rifampicin'),
      L('RHZ paediatric', 60, 'rhz', 'pyrazinamide'),
      L('Ethambutol', 60, 'ethambutol'),
      L('Isoniazid', 100, 'isoniazid'),
      L('Pyridoxine', 100, 'pyridoxine', 'vitamin b6'),
    ],
  },
  dialysis: {
    label: 'Dialysis unit',
    items: [
      L('Heparin', 20, 'heparin'),
      L('Erythropoietin', 10, 'epoetin', 'erythropoietin'),
      L('Iron sucrose', 10, 'iron sucrose', 'venofer'),
      L('Calcium carbonate', 100, 'calcium carbonate'),
      L('Alfacalcidol', 30, 'alfacalcidol', 'calcitriol'),
      L('Folic acid', 60, 'folic'),
      L('Furosemide', 60, 'furosemide', 'frusemide'),
      L('Amlodipine', 60, 'amlodipine'),
      L('Sodium bicarbonate', 10, 'sodium bicarbonate', 'bicarbonate'),
      L('Calcium gluconate', 5, 'calcium gluconate'),
      L('Paracetamol', 50, 'paracetamol'),
      L('Sodium chloride 0.9%', 50, 'sodium chloride 0.9', 'normal saline', 'sodium chloride'),
    ],
  },
  dental: {
    label: 'Dental',
    items: [
      L('Lidocaine with adrenaline (cartridge)', 50, 'lidocaine adrenaline', 'lignocaine adrenaline', 'lidocaine'),
      L('Articaine', 20, 'articaine'),
      L('Amoxicillin', 100, 'amoxicillin'),
      L('Metronidazole', 100, 'metronidazole'),
      L('Ibuprofen', 100, 'ibuprofen'),
      L('Paracetamol', 100, 'paracetamol'),
      L('Chlorhexidine mouthwash', 10, 'chlorhexidine'),
    ],
  },
  eye: {
    label: 'Eye clinic',
    items: [
      L('Tetracycline eye ointment', 20, 'tetracycline eye', 'tetracycline -tab -tablet -capsule -capsules'),
      L('Chloramphenicol eye drops', 20, 'chloramphenicol'),
      L('Ciprofloxacin eye drops', 20, 'ciprofloxacin eye', 'ciprofloxacin'),
      L('Dexamethasone eye drops', 10, 'dexamethasone eye', 'dexamethasone'),
      L('Tropicamide', 5, 'tropicamide'),
      L('Atropine eye drops', 5, 'atropine eye', 'atropine'),
      L('Timolol', 10, 'timolol'),
      L('Acetazolamide', 30, 'acetazolamide'),
      L('Tetracaine eye drops', 5, 'tetracaine', 'amethocaine', 'proparacaine'),
    ],
  },
  radiology: {
    label: 'Radiology & imaging',
    items: [
      L('Contrast (iohexol)', 10, 'iohexol', 'omnipaque', 'contrast'),
      L('Hydrocortisone 100 mg', 5, 'hydrocortisone -tab -tabs -tablet -tablets -capsule -capsules -syrup -susp -suspension -cream -ointment -gel'),
      L('Adrenaline 1 mg/mL', 5, 'adrenaline', 'epinephrine'),
      L('Chlorpheniramine injection', 5, 'chlorphen'),
      L('Hyoscine butylbromide', 5, 'hyoscine', 'buscopan'),
      L('Sodium chloride 0.9%', 10, 'sodium chloride 0.9', 'normal saline', 'sodium chloride'),
      L('Water for injection', 10, 'water for injection', 'sterile water'),
    ],
  },
  endoscopy: {
    label: 'Endoscopy',
    items: [
      L('Midazolam', 10, 'midazolam'),
      L('Pethidine / fentanyl', 5, 'pethidine', 'fentanyl'),
      L('Lidocaine spray', 5, 'lidocaine spray', 'lignocaine spray', 'lidocaine'),
      L('Hyoscine butylbromide', 10, 'hyoscine', 'buscopan'),
      L('Adrenaline 1 mg/mL', 5, 'adrenaline', 'epinephrine'),
      L('Naloxone', 5, 'naloxone'),
      L('Flumazenil', 2, 'flumazenil'),
      L('Pantoprazole IV', 5, 'pantoprazole', 'omeprazole'),
      L('Simethicone', 5, 'simethicone'),
      L('Sodium chloride 0.9%', 10, 'sodium chloride 0.9', 'normal saline', 'sodium chloride'),
    ],
  },
  mch: {
    label: 'MCH / family planning',
    items: [
      L('BCG vaccine', 20, 'bcg'),
      L('Polio vaccine (bOPV / IPV)', 20, 'polio', 'bopv', 'opv', 'ipv'),
      L('Pentavalent vaccine', 20, 'pentavalent', 'dpt', 'hexavalent'),
      L('Pneumococcal vaccine (PCV)', 20, 'pneumococcal', 'pcv'),
      L('Rotavirus vaccine', 20, 'rotavirus', 'rotarix'),
      L('Measles-rubella vaccine', 20, 'measles', 'rubella'),
      L('Tetanus-diphtheria (Td)', 20, 'tetanus', 'td vaccine'),
      L('Vitamin A', 50, 'vitamin a', 'retinol'),
      L('Medroxyprogesterone injection (Depo)', 50, 'medroxyprogesterone', 'depo'),
      L('Contraceptive implant', 10, 'jadelle', 'implanon', 'etonogestrel', 'levonorgestrel implant'),
      L('Combined oral contraceptive', 30, 'microgynon', 'ethinylestradiol', 'combined oral'),
      L('Progestin-only pill', 20, 'microlut', 'progestin', 'norethisterone'),
      L('Emergency contraceptive', 10, 'postinor', 'levonorgestrel -implant'),
      L('Condoms', 100, 'condom'),
      L('Iron and folic acid (IFAS)', 100, 'ferrous folic', 'ifas', 'ferrous', 'folic'),
      L('ORS', 50, 'oral rehydration', 'ors'),
      L('Zinc', 50, 'zinc'),
      L('Albendazole', 50, 'albendazole', 'mebendazole'),
      L('Paracetamol syrup', 30, 'paracetamol syrup', 'paracetamol susp', 'paracetamol'),
    ],
  },
}

// The most specific words first: "Eye Clinic" is the eye list, not outpatient; "Theatre" before "surgical".
export const PLACE_KINDS = [
  ['icu', /\b(icu|hdu)\b|critical|intensive/],
  ['emergency', /emerg|casualt|a ?& ?e\b|\bed\b|resus|trauma/],
  ['mch', /\bmch\b|family planning|immuni[sz]|child welfare|maternal and child/],
  ['paediatric', /\bnbu\b|newborn|neonat|paed|pediat|child/],
  ['maternity', /matern|labou?r|antenatal|postnatal|obstet|gyna?ec/],
  ['theatre', /theat|operating|recovery|\bor\b/],
  ['eye', /\beye\b|ophthal/],
  ['dental', /dent/],
  ['oncology', /oncol|cancer|chemo/],
  ['art', /\bart\b|\bccc\b|comprehensive care|\bhiv\b/],
  ['tb', /\btb\b|tubercul|chest clinic/],
  ['dialysis', /dialys|renal/],
  ['radiology', /radiol|imaging|x-?ray|\bct\b|mri/],
  ['endoscopy', /endoscop/],
  ['outpatient', /outpatient|\bopd\b|clinic|dispens/],
  ['ward', /ward|inpatient|\bipd\b|medical|surgical|male|female|general|orthop|private|amenity/],
]

/** Which standard list suits a place, from its name. Wards and unknown places get the ward list. */
export function listKeyFor(name = '') {
  const n = String(name).toLowerCase()
  return (PLACE_KINDS.find(([, re]) => re.test(n)) || ['ward'])[0]
}

const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const words = (phrase) => phrase.toLowerCase().split(/\s+/).filter(Boolean)
const has = (text, w) => new RegExp(`(^|[^a-z0-9])${esc(w)}(?![a-z0-9])`).test(text) || (w.length > 4 && text.includes(w))
// every word must be there; a word written -like-this must not be
const hit = (text, phrase) => words(phrase).every((w) => (w.startsWith('-') ? !has(text, w.slice(1)) : has(text, w)))

/**
 * The hospital's own medicines for a standard list. For each line the first set of words that finds something wins,
 * and among those the item with the most stock. Returns { found: [{ line, item }], missing: [line] }.
 */
export function matchList(lines = [], inventory = []) {
  const items = inventory.filter((i) => i && i.id).map((i) => ({ i, text: `${i.drug_name || ''} ${i.generic_name || ''}`.toLowerCase() }))
  const used = new Set()
  const found = [], missing = []
  for (const line of lines) {
    let best = null
    for (const phrase of line.find) {
      const hits = items.filter((x) => !used.has(x.i.id) && hit(x.text, phrase))
      if (hits.length) { best = hits.sort((a, b) => Number(b.i.quantity_in_stock || 0) - Number(a.i.quantity_in_stock || 0))[0].i; break }
    }
    if (best) { used.add(best.id); found.push({ line, item: best }) } else missing.push(line)
  }
  return { found, missing }
}

/** Lines to send so every drug on the list is back at its level, never more than the main pharmacy has. */
export function fillLines(rows = [], mainStock = {}) {
  const send = [], short = []
  for (const r of rows) {
    if (r.active === false) continue
    const need = Math.max(0, Number(r.par_level || 0) - Number(r.quantity || 0))
    if (!need) continue
    const have = Math.max(0, Math.floor(Number(mainStock[r.inventory_id] || 0)))
    const qty = Math.min(need, have)
    if (qty > 0) send.push({ inventory_id: r.inventory_id, quantity: qty, drug_name: r.drug_name })
    if (qty < need) short.push(r.drug_name)
  }
  return { send, short }
}

/**
 * What a hospital department needs, by its name. 'skip': no clinical drugs (finance, records, the laboratory, the
 * pharmacy itself...). A dispensing pharmacy of its own where Kenyan hospitals run one: CCC (ARVs), TB clinic and
 * oncology (chemotherapy). Served by an existing pharmacy: emergency, maternity, paediatrics. Department stock where
 * staff give drugs during a procedure: theatre, ICU, dialysis, imaging, endoscopy, dental, eye, MCH / family planning.
 * Every other clinic (medicine, surgery, ENT, skin, psychiatry...) is served by the Outpatient pharmacy.
 * Order matters: the first rule that matches wins. Also used by docs/sql/58_set_up_pharmacies.sql.
 */
export const DEPARTMENT_RULES = [
  ['skip', /financ|account|billing|cashier|revenue|\bhr\b|human resource|reception|registr|records|health info|admin|\bict\b|\bit\b|kitchen|catering|nutrition|laundry|mortuary|security|procure|supply|store|maintenance|transport|house ?keep|clean|customer|insurance|claims|laborator|\blab\b|patholog|blood|pharm|physio|occupational|social work|chaplain|medical engineer/],
  ['art', /\bccc\b|comprehensive care|\bhiv\b|\bart\b|antiretro/],
  ['tb', /\btb\b|tubercul|chest clinic/],
  ['oncology', /oncol|cancer|chemo/],
  ['emergency', /emerg|casualt|a ?& ?e\b|accident|trauma|resus/],
  ['icu', /\b(icu|hdu)\b|critical|intensive/],
  ['mch', /\bmch\b|family planning|immuni[sz]|child welfare|maternal and child/],
  ['maternity', /matern|labou?r|antenatal|postnatal|obstet|gyna?ec|midwi/],
  ['paediatric', /\bnbu\b|newborn|neonat|paed|pediat|child(?! welfare)/],
  ['theatre', /theat|operating|anaesth|anesth|recovery/],
  ['dialysis', /dialys|renal|nephro/],
  ['radiology', /radiol|imaging|x-?ray|\bct\b|mri|ultrasound|sonogra/],
  ['endoscopy', /endoscop|gastroscop|colonoscop/],
  ['dental', /dent|oral/],
  ['eye', /\beye\b|ophthal|optic|optom/],
  ['clinic', /./],
]

/** Kind of a department from its name (see DEPARTMENT_RULES). */
export function departmentKind(name = '') {
  const n = String(name).toLowerCase().trim()
  if (!n) return 'skip'
  return DEPARTMENT_RULES.find(([, re]) => re.test(n))[0]
}

/**
 * Places a hospital starts with. Dispensing pharmacies: outpatient, emergency, maternity, paediatrics, a back-up for
 * every inpatient, one on every ward (the ward's own shelf, which its nurses also give from), and CCC, TB clinic and
 * oncology pharmacies when the hospital has those departments. Each pharmacy serves the hospital's own department
 * names, so prescriptions from them reach it. Department stock for theatre, ICU, dialysis, imaging, endoscopy and any
 * dental, eye or MCH department. Returns [{ name, kind, departments }].
 */
export function setupPlan(wardNames = [], departmentNames = []) {
  const clean = (list) => [...new Set(list.map((w) => String(w || '').trim()).filter((w) => w.length >= 2))]
  const wards = clean(wardNames)
  const depts = clean(departmentNames).filter((d) => !wards.some((w) => w.toLowerCase() === d.toLowerCase()))
  const of = (kind) => depts.filter((d) => departmentKind(d) === kind)
  const hasWard = (re) => wards.some((w) => re.test(w.toLowerCase()))
  const sat = (name, base, kinds) => ({ name, kind: 'satellite', departments: [...new Set([...base, ...kinds.flatMap(of)])] })
  const own = (kind, name) => (of(kind).length ? [sat(name, [], [kind])] : [])
  const stock = (kind, name) => (of(kind).length ? of(kind) : [name]).map((n) => ({ name: n, kind: 'department', departments: [] }))
  const plan = [
    sat('Outpatient pharmacy', ['Outpatient', 'General Medicine'], ['clinic']),
    sat('Emergency pharmacy', ['Emergency', 'Casualty', 'Accident & Emergency'], ['emergency']),
    sat('Maternity pharmacy', ['Maternity', 'Obstetrics & Gynaecology'], ['maternity']),
    sat('Paediatric pharmacy', ['Paediatrics'], ['paediatric']),
    sat('Inpatient pharmacy', ['Inpatient'], []),
    ...own('art', 'CCC pharmacy'),
    ...own('tb', 'TB clinic pharmacy'),
    ...own('oncology', 'Oncology pharmacy'),
    ...wards.map((w) => ({ name: w, kind: 'satellite', departments: [w] })),
    ...(hasWard(/\b(icu|hdu)\b|critical|intensive/) ? [] : stock('icu', 'ICU / HDU')),
    ...stock('theatre', 'Theatre'),
    ...stock('dialysis', 'Dialysis unit'),
    ...stock('radiology', 'Radiology & Imaging'),
    ...stock('endoscopy', 'Endoscopy'),
    ...['dental', 'eye', 'mch'].flatMap((k) => of(k).map((n) => ({ name: n, kind: 'department', departments: [] }))),
  ]
  const seen = new Set()
  return plan.filter((p) => { const k = p.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true })
}
