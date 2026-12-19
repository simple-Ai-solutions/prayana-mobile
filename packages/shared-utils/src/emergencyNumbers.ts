// @ts-nocheck — pure JS utility; types deliberately deferred.
// utils/emergencyNumbers.js - Emergency contact numbers by country

export const EMERGENCY_NUMBERS = {
  // Asia
  "Afghanistan": [
    { label: "Police", number: "119", color: "#F43F5E" },
    { label: "Medical", number: "102", color: "#06B6D4" }
  ],
  "Bangladesh": [
    { label: "Police", number: "999", color: "#F43F5E" },
    { label: "Fire", number: "16163", color: "#F97316" },
    { label: "Medical", number: "199", color: "#06B6D4" }
  ],
  "Bhutan": [
    { label: "Police", number: "113", color: "#F43F5E" },
    { label: "Medical", number: "112", color: "#06B6D4" }
  ],
  "Cambodia": [
    { label: "Police", number: "117", color: "#F43F5E" },
    { label: "Fire", number: "118", color: "#F97316" },
    { label: "Medical", number: "119", color: "#06B6D4" }
  ],
  "China": [
    { label: "Police", number: "110", color: "#F43F5E" },
    { label: "Fire", number: "119", color: "#F97316" },
    { label: "Medical", number: "120", color: "#06B6D4" }
  ],
  "India": [
    // 112 reaches police, fire and ambulance anywhere in India (ERSS).
    { label: "All emergencies", number: "112", color: "#F43F5E" },
    { label: "Ambulance", number: "108", color: "#06B6D4" },
    { label: "Police", number: "100", color: "#F43F5E" },
    { label: "Fire", number: "101", color: "#F97316" },
    { label: "Medical", number: "102", color: "#06B6D4" },
    { label: "Tourist help", number: "1363", color: "#8B5CF6" }
  ],
  "Indonesia": [
    { label: "Police", number: "110", color: "#F43F5E" },
    { label: "Fire", number: "113", color: "#F97316" },
    { label: "Medical", number: "118", color: "#06B6D4" }
  ],
  "Japan": [
    { label: "Police", number: "110", color: "#F43F5E" },
    { label: "Fire", number: "119", color: "#F97316" },
    { label: "Medical", number: "119", color: "#06B6D4" },
    { label: "Coast Guard", number: "118", color: "#8B5CF6" }
  ],
  "Malaysia": [
    { label: "Emergency", number: "999", color: "#F43F5E" },
    { label: "Police", number: "999", color: "#F97316" },
    { label: "Fire", number: "994", color: "#06B6D4" }
  ],
  "Maldives": [
    { label: "Police", number: "119", color: "#F43F5E" },
    { label: "Medical", number: "102", color: "#06B6D4" }
  ],
  "Nepal": [
    { label: "Police", number: "100", color: "#F43F5E" },
    { label: "Fire", number: "101", color: "#F97316" },
    { label: "Medical", number: "102", color: "#06B6D4" },
    { label: "Tourist", number: "1144", color: "#8B5CF6" }
  ],
  "Pakistan": [
    { label: "Police", number: "15", color: "#F43F5E" },
    { label: "Fire", number: "16", color: "#F97316" },
    { label: "Medical", number: "115", color: "#06B6D4" }
  ],
  "Philippines": [
    { label: "Emergency", number: "911", color: "#F43F5E" },
    { label: "Police", number: "911", color: "#F97316" },
    { label: "Medical", number: "911", color: "#06B6D4" }
  ],
  "Singapore": [
    { label: "Police", number: "999", color: "#F43F5E" },
    { label: "Fire", number: "995", color: "#F97316" },
    { label: "Medical", number: "995", color: "#06B6D4" },
    { label: "Emergency", number: "999", color: "#8B5CF6" }
  ],
  "South Korea": [
    { label: "Police", number: "112", color: "#F43F5E" },
    { label: "Fire", number: "119", color: "#F97316" },
    { label: "Medical", number: "119", color: "#06B6D4" }
  ],
  "Sri Lanka": [
    { label: "Police", number: "119", color: "#F43F5E" },
    { label: "Fire", number: "110", color: "#F97316" },
    { label: "Medical", number: "110", color: "#06B6D4" }
  ],
  "Thailand": [
    { label: "Police", number: "191", color: "#F43F5E" },
    { label: "Fire", number: "199", color: "#F97316" },
    { label: "Medical", number: "1669", color: "#06B6D4" },
    { label: "Tourist", number: "1155", color: "#8B5CF6" }
  ],
  "Vietnam": [
    { label: "Police", number: "113", color: "#F43F5E" },
    { label: "Fire", number: "114", color: "#F97316" },
    { label: "Medical", number: "115", color: "#06B6D4" }
  ],

  // Middle East
  "UAE": [
    { label: "Police", number: "999", color: "#F43F5E" },
    { label: "Fire", number: "997", color: "#F97316" },
    { label: "Medical", number: "998", color: "#06B6D4" },
    { label: "Emergency", number: "999", color: "#8B5CF6" }
  ],
  "Saudi Arabia": [
    { label: "Police", number: "999", color: "#F43F5E" },
    { label: "Fire", number: "998", color: "#F97316" },
    { label: "Medical", number: "997", color: "#06B6D4" }
  ],
  "Qatar": [
    { label: "Emergency", number: "999", color: "#F43F5E" },
    { label: "Police", number: "999", color: "#F97316" },
    { label: "Medical", number: "999", color: "#06B6D4" }
  ],
  "Israel": [
    { label: "Police", number: "100", color: "#F43F5E" },
    { label: "Fire", number: "102", color: "#F97316" },
    { label: "Medical", number: "101", color: "#06B6D4" }
  ],
  "Turkey": [
    { label: "Police", number: "155", color: "#F43F5E" },
    { label: "Fire", number: "110", color: "#F97316" },
    { label: "Medical", number: "112", color: "#06B6D4" }
  ],

  // Europe
  "UK": [
    { label: "Emergency", number: "999", color: "#F43F5E" },
    { label: "Police", number: "999", color: "#F97316" },
    { label: "Fire", number: "999", color: "#06B6D4" },
    { label: "Medical", number: "999", color: "#8B5CF6" }
  ],
  "France": [
    { label: "Emergency", number: "112", color: "#F43F5E" },
    { label: "Police", number: "17", color: "#F97316" },
    { label: "Fire", number: "18", color: "#06B6D4" },
    { label: "Medical", number: "15", color: "#8B5CF6" }
  ],
  "Germany": [
    { label: "Emergency", number: "112", color: "#F43F5E" },
    { label: "Police", number: "110", color: "#F97316" },
    { label: "Fire", number: "112", color: "#06B6D4" }
  ],
  "Italy": [
    { label: "Emergency", number: "112", color: "#F43F5E" },
    { label: "Police", number: "113", color: "#F97316" },
    { label: "Fire", number: "115", color: "#06B6D4" },
    { label: "Medical", number: "118", color: "#8B5CF6" }
  ],
  "Spain": [
    { label: "Emergency", number: "112", color: "#F43F5E" },
    { label: "Police", number: "091", color: "#F97316" },
    { label: "Medical", number: "112", color: "#06B6D4" }
  ],
  "Netherlands": [
    { label: "Emergency", number: "112", color: "#F43F5E" },
    { label: "Police", number: "112", color: "#F97316" },
    { label: "Medical", number: "112", color: "#06B6D4" }
  ],
  "Switzerland": [
    { label: "Police", number: "117", color: "#F43F5E" },
    { label: "Fire", number: "118", color: "#F97316" },
    { label: "Medical", number: "144", color: "#06B6D4" }
  ],
  "Russia": [
    { label: "Emergency", number: "112", color: "#F43F5E" },
    { label: "Police", number: "102", color: "#F97316" },
    { label: "Medical", number: "103", color: "#06B6D4" }
  ],

  // Americas
  "USA": [
    { label: "Emergency", number: "911", color: "#F43F5E" },
    { label: "Police", number: "911", color: "#F97316" },
    { label: "Fire", number: "911", color: "#06B6D4" },
    { label: "Medical", number: "911", color: "#8B5CF6" }
  ],
  "Canada": [
    { label: "Emergency", number: "911", color: "#F43F5E" },
    { label: "Police", number: "911", color: "#F97316" },
    { label: "Fire", number: "911", color: "#06B6D4" },
    { label: "Medical", number: "911", color: "#8B5CF6" }
  ],
  "Mexico": [
    { label: "Emergency", number: "911", color: "#F43F5E" },
    { label: "Police", number: "911", color: "#F97316" },
    { label: "Medical", number: "911", color: "#06B6D4" }
  ],
  "Brazil": [
    { label: "Police", number: "190", color: "#F43F5E" },
    { label: "Fire", number: "193", color: "#F97316" },
    { label: "Medical", number: "192", color: "#06B6D4" }
  ],
  "Argentina": [
    { label: "Emergency", number: "911", color: "#F43F5E" },
    { label: "Police", number: "911", color: "#F97316" },
    { label: "Medical", number: "107", color: "#06B6D4" }
  ],

  // Oceania
  "Australia": [
    { label: "Emergency", number: "000", color: "#F43F5E" },
    { label: "Police", number: "000", color: "#F97316" },
    { label: "Fire", number: "000", color: "#06B6D4" },
    { label: "Medical", number: "000", color: "#8B5CF6" }
  ],
  "New Zealand": [
    { label: "Emergency", number: "111", color: "#F43F5E" },
    { label: "Police", number: "111", color: "#F97316" },
    { label: "Fire", number: "111", color: "#06B6D4" },
    { label: "Medical", number: "111", color: "#8B5CF6" }
  ],

  // Africa
  "Egypt": [
    { label: "Police", number: "122", color: "#F43F5E" },
    { label: "Fire", number: "180", color: "#F97316" },
    { label: "Medical", number: "123", color: "#06B6D4" }
  ],
  "South Africa": [
    { label: "Emergency", number: "10111", color: "#F43F5E" },
    { label: "Police", number: "10111", color: "#F97316" },
    { label: "Medical", number: "10177", color: "#06B6D4" }
  ],
  "Morocco": [
    { label: "Police", number: "19", color: "#F43F5E" },
    { label: "Fire", number: "15", color: "#F97316" },
    { label: "Medical", number: "15", color: "#06B6D4" }
  ],
  "Kenya": [
    { label: "Police", number: "999", color: "#F43F5E" },
    { label: "Fire", number: "999", color: "#F97316" },
    { label: "Medical", number: "999", color: "#06B6D4" }
  ],

  // Default for unknown countries (EU standard)
  "Unknown": [
    { label: "Emergency", number: "112", color: "#F43F5E" },
    { label: "Police", number: "112", color: "#F97316" },
    { label: "Fire", number: "112", color: "#06B6D4" },
    { label: "Medical", number: "112", color: "#8B5CF6" }
  ]
};

export function getEmergencyNumbers(country) {
  return EMERGENCY_NUMBERS[country] || EMERGENCY_NUMBERS["Unknown"];
}
