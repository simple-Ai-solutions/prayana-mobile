// What a booking asks of each traveller, by what the activity needs. The
// phone's copy of the website's components/booking/travellerRules.js, so the
// app asks for the same things the web does and the server checks:
//   • age        — the trip has an age band (eligibility.ageMin / ageMax)
//   • gender     — a women-only or men-only trip
//   • govtId     — permit treks (safetyDeclarations.requiresGovtId): every
//                  adult gives a DL / PAN / passport, or the server says no
//   • emergency  — trips with a waiver: one emergency contact
//   • diet       — multi-day trips (meals)

export type Gender = '' | 'female' | 'male' | 'other';
export type GovtIdType = '' | 'driving_licence' | 'pan' | 'passport';

/** One traveller as the booking screen keeps them. */
export type Traveller = {
  name: string;
  age: string;
  gender?: Gender;
  govtIdType?: GovtIdType;
  govtIdNumber?: string;
  diet?: string[];
};

export type TravellerFields = { age: boolean; gender: boolean; govtId: boolean; emergency: boolean; diet: boolean };

export const DIETS = ['Vegetarian', 'Vegan', 'Jain', 'Gluten-free', 'Nut allergy'];
export const GENDERS: { value: Exclude<Gender, ''>; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
];
export const GOVT_IDS: { value: Exclude<GovtIdType, ''>; label: string }[] = [
  { value: 'driving_licence', label: 'Driving Licence' },
  { value: 'pan', label: 'PAN' },
  { value: 'passport', label: 'Passport' },
];
export const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

/** Which details this activity asks for. */
export function travellerFields(activity: any): TravellerFields {
  const e = activity?.eligibility || {};
  return {
    age: !!(e.ageMin || e.ageMax),
    gender: !!(e.gender && e.gender !== 'all'),
    govtId: !!activity?.safetyDeclarations?.requiresGovtId,
    emergency: !!activity?.safetyDeclarations?.requiresWaiver,
    diet: activity?.duration?.unit === 'days',
  };
}

/**
 * Whether the activity needs traveller details at all. Short activities
 * (rides, water sports, tickets) need only the booking contact.
 */
export function needsTravellerDetails(activity: any): boolean {
  if (!activity) return false;
  const f = travellerFields(activity);
  return f.diet || f.age || f.gender || f.govtId || f.emergency;
}

/**
 * Check the adults (lead first) against the trip's rules. Names and the
 * adult/child age ranges are checked by the screen; this is the rest.
 * Returns what's wrong, for a toast, or null.
 */
export function eligibilityProblem(
  activity: any,
  adults: { label: string; p: Traveller }[],
  children: { label: string; p: Traveller }[],
  emergency: { name: string; phone: string },
): { title: string; text: string } | null {
  const f = travellerFields(activity);
  const e = activity?.eligibility || {};
  if (f.age) {
    for (const { label, p } of [...adults, ...children]) {
      if (!p.age) return { title: `${label}: age needed`, text: `This trip has an age limit, so we need everyone's age.` };
      const age = Number(p.age);
      if (e.ageMin && age < e.ageMin) return { title: `${label}: too young`, text: `This trip is for ages ${e.ageMin}+.` };
      if (e.ageMax && age > e.ageMax) return { title: `${label}: over the age limit`, text: `This trip is for ages up to ${e.ageMax}.` };
    }
  }
  if (f.gender) {
    const wanted = e.gender === 'women' ? 'female' : 'male';
    const kind = e.gender === 'women' ? 'women-only' : 'men-only';
    for (const { label, p } of adults) {
      if (!p.gender) return { title: `${label}: gender needed`, text: `This trip is ${kind}.` };
      if (p.gender !== wanted && p.gender !== 'other') return { title: `This trip is ${kind}`, text: `${label} can't join this batch.` };
    }
  }
  if (f.govtId) {
    for (const { label, p } of adults) {
      if (!p.govtIdType || !p.govtIdNumber?.trim()) {
        return { title: `${label}: ID needed`, text: 'A Driving Licence, PAN or passport for every adult, for the trek permit.' };
      }
      if (p.govtIdType === 'pan' && !PAN.test(p.govtIdNumber.trim().toUpperCase())) {
        return { title: `${label}: check the PAN`, text: 'A PAN looks like ABCDE1234F.' };
      }
    }
  }
  if (f.emergency && (!emergency.name.trim() || emergency.phone.replace(/\D/g, '').length < 10)) {
    return { title: 'Emergency contact needed', text: 'A name and a 10-digit number for someone not on the trip.' };
  }
  return null;
}

/** The per-traveller extras in the shape Booking.participantDetails stores. */
export function travellerExtras(p: Traveller | undefined, f: TravellerFields, adult: boolean) {
  if (!p) return {};
  return {
    ...(f.gender && adult && p.gender ? { gender: p.gender } : {}),
    ...(f.govtId && adult && p.govtIdType
      ? { govtIdType: p.govtIdType, govtIdNumber: (p.govtIdNumber || '').trim().toUpperCase() }
      : {}),
    ...(f.diet && p.diet?.length ? { dietaryRestrictions: p.diet } : {}),
  };
}
