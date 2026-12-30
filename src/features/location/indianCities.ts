export interface IndianCity {
  name: string;
  state: string;
  popular?: boolean;
  lat: number;
  lng: number;
}

export const POPULAR_CITY_NAMES = [
  "Mumbai",
  "Delhi NCR",
  "Bengaluru",
  "Hyderabad",
  "Chennai",
  "Kolkata",
  "Pune",
  "Ahmedabad",
] as const;

export const INDIAN_CITIES: IndianCity[] = [
  // Popular Metro Cities
  { name: "Mumbai", state: "Maharashtra", popular: true, lat: 19.076, lng: 72.8777 },
  { name: "Delhi NCR", state: "Delhi", popular: true, lat: 28.6139, lng: 77.209 },
  { name: "Bengaluru", state: "Karnataka", popular: true, lat: 12.9716, lng: 77.5946 },
  { name: "Hyderabad", state: "Telangana", popular: true, lat: 17.385, lng: 78.4867 },
  { name: "Chennai", state: "Tamil Nadu", popular: true, lat: 13.0827, lng: 80.2707 },
  { name: "Kolkata", state: "West Bengal", popular: true, lat: 22.5726, lng: 88.3639 },
  { name: "Pune", state: "Maharashtra", popular: true, lat: 18.5204, lng: 73.8567 },
  { name: "Ahmedabad", state: "Gujarat", popular: true, lat: 23.0225, lng: 72.5714 },

  // Alphabetical Indian Cities, Towns & Districts
  { name: "Agartala", state: "Tripura", lat: 23.8315, lng: 91.2868 },
  { name: "Agra", state: "Uttar Pradesh", lat: 27.1767, lng: 78.0081 },
  { name: "Aizawl", state: "Mizoram", lat: 23.7271, lng: 92.7176 },
  { name: "Ajmer", state: "Rajasthan", lat: 26.4499, lng: 74.6399 },
  { name: "Akola", state: "Maharashtra", lat: 20.7002, lng: 77.0082 },
  { name: "Aligarh", state: "Uttar Pradesh", lat: 27.8974, lng: 78.088 },
  { name: "Allahabad (Prayagraj)", state: "Uttar Pradesh", lat: 25.4358, lng: 81.8463 },
  { name: "Alwar", state: "Rajasthan", lat: 27.553, lng: 76.6346 },
  { name: "Ambala", state: "Haryana", lat: 30.3782, lng: 76.7767 },
  { name: "Amravati", state: "Maharashtra", lat: 20.932, lng: 77.7523 },
  { name: "Amritsar", state: "Punjab", lat: 31.634, lng: 74.8723 },
  { name: "Anand", state: "Gujarat", lat: 22.5645, lng: 72.9289 },
  { name: "Anantapur", state: "Andhra Pradesh", lat: 14.6819, lng: 77.6006 },
  { name: "Asansol", state: "West Bengal", lat: 23.6739, lng: 86.9524 },
  { name: "Aurangabad (Chhatrapati Sambhajinagar)", state: "Maharashtra", lat: 19.8762, lng: 75.3433 },
  { name: "Ayodhya", state: "Uttar Pradesh", lat: 26.7922, lng: 82.1998 },
  { name: "Bareilly", state: "Uttar Pradesh", lat: 28.367, lng: 79.4304 },
  { name: "Bathinda", state: "Punjab", lat: 30.211, lng: 74.9455 },
  { name: "Belagavi", state: "Karnataka", lat: 15.8497, lng: 74.4977 },
  { name: "Bellary (Ballari)", state: "Karnataka", lat: 15.1394, lng: 76.9214 },
  { name: "Bhagalpur", state: "Bihar", lat: 25.2425, lng: 86.9842 },
  { name: "Bharatpur", state: "Rajasthan", lat: 27.2152, lng: 77.503 },
  { name: "Bharuch", state: "Gujarat", lat: 21.7051, lng: 72.9959 },
  { name: "Bhavnagar", state: "Gujarat", lat: 21.7645, lng: 72.1519 },
  { name: "Bhilai", state: "Chhattisgarh", lat: 21.1938, lng: 81.3509 },
  { name: "Bhilwara", state: "Rajasthan", lat: 25.3407, lng: 74.6313 },
  { name: "Bhopal", state: "Madhya Pradesh", lat: 23.2599, lng: 77.4126 },
  { name: "Bhubaneswar", state: "Odisha", lat: 20.2961, lng: 85.8245 },
  { name: "Bikaner", state: "Rajasthan", lat: 28.0229, lng: 73.3119 },
  { name: "Bilaspur", state: "Chhattisgarh", lat: 22.0797, lng: 82.1409 },
  { name: "Bokaro", state: "Jharkhand", lat: 23.6693, lng: 86.1511 },
  { name: "Chandigarh", state: "Chandigarh", lat: 30.7333, lng: 76.7794 },
  { name: "Coimbatore", state: "Tamil Nadu", lat: 11.0168, lng: 76.9558 },
  { name: "Cuttack", state: "Odisha", lat: 20.4625, lng: 85.883 },
  { name: "Darbhanga", state: "Bihar", lat: 26.1542, lng: 85.8918 },
  { name: "Davanagere", state: "Karnataka", lat: 14.4644, lng: 75.9218 },
  { name: "Dehradun", state: "Uttarakhand", lat: 30.3165, lng: 78.0322 },
  { name: "Dhanbad", state: "Jharkhand", lat: 23.7957, lng: 86.4304 },
  { name: "Dharwad", state: "Karnataka", lat: 15.4589, lng: 75.0078 },
  { name: "Dibrugarh", state: "Assam", lat: 27.4728, lng: 94.912 },
  { name: "Dimapur", state: "Nagaland", lat: 25.9091, lng: 93.7266 },
  { name: "Durgapur", state: "West Bengal", lat: 23.5204, lng: 87.3119 },
  { name: "Erode", state: "Tamil Nadu", lat: 11.341, lng: 77.7172 },
  { name: "Faridabad", state: "Haryana", lat: 28.4089, lng: 77.3178 },
  { name: "Firozabad", state: "Uttar Pradesh", lat: 27.1592, lng: 78.3957 },
  { name: "Gandhinagar", state: "Gujarat", lat: 23.2156, lng: 72.6369 },
  { name: "Gangtok", state: "Sikkim", lat: 27.3314, lng: 88.6138 },
  { name: "Gaya", state: "Bihar", lat: 24.7914, lng: 85.0002 },
  { name: "Ghaziabad", state: "Uttar Pradesh", lat: 28.6692, lng: 77.4538 },
  { name: "Goa (Panaji)", state: "Goa", lat: 15.4909, lng: 73.8278 },
  { name: "Gorakhpur", state: "Uttar Pradesh", lat: 26.7606, lng: 83.3732 },
  { name: "Greater Noida", state: "Uttar Pradesh", lat: 28.4744, lng: 77.504 },
  { name: "Guntur", state: "Andhra Pradesh", lat: 16.3067, lng: 80.4365 },
  { name: "Gurugram", state: "Haryana", lat: 28.4595, lng: 77.0266 },
  { name: "Guwahati", state: "Assam", lat: 26.1445, lng: 91.7362 },
  { name: "Gwalior", state: "Madhya Pradesh", lat: 26.2183, lng: 78.1828 },
  { name: "Haldwani", state: "Uttarakhand", lat: 29.2183, lng: 79.513 },
  { name: "Haridwar", state: "Uttarakhand", lat: 29.9457, lng: 78.1642 },
  { name: "Hisar", state: "Haryana", lat: 29.1492, lng: 75.7217 },
  { name: "Hosur", state: "Tamil Nadu", lat: 12.7409, lng: 77.8253 },
  { name: "Howrah", state: "West Bengal", lat: 22.5958, lng: 88.2636 },
  { name: "Hubballi", state: "Karnataka", lat: 15.3647, lng: 75.124 },
  { name: "Imphal", state: "Manipur", lat: 24.817, lng: 93.9368 },
  { name: "Indore", state: "Madhya Pradesh", lat: 22.7196, lng: 75.8577 },
  { name: "Itanagar", state: "Arunachal Pradesh", lat: 27.0844, lng: 93.6053 },
  { name: "Jabalpur", state: "Madhya Pradesh", lat: 23.1815, lng: 79.9864 },
  { name: "Jaipur", state: "Rajasthan", lat: 26.9124, lng: 75.7873 },
  { name: "Jalandhar", state: "Punjab", lat: 31.326, lng: 75.5762 },
  { name: "Jalgaon", state: "Maharashtra", lat: 21.0077, lng: 75.5626 },
  { name: "Jammu", state: "Jammu & Kashmir", lat: 32.7266, lng: 74.857 },
  { name: "Jamnagar", state: "Gujarat", lat: 22.4707, lng: 70.0577 },
  { name: "Jamshedpur", state: "Jharkhand", lat: 22.8046, lng: 86.2029 },
  { name: "Jhansi", state: "Uttar Pradesh", lat: 25.4484, lng: 78.5685 },
  { name: "Jodhpur", state: "Rajasthan", lat: 26.2389, lng: 73.0243 },
  { name: "Junagadh", state: "Gujarat", lat: 21.5222, lng: 70.4579 },
  { name: "Kakinada", state: "Andhra Pradesh", lat: 16.9891, lng: 82.2475 },
  { name: "Kalyan-Dombivli", state: "Maharashtra", lat: 19.2403, lng: 73.1305 },
  { name: "Kannur", state: "Kerala", lat: 11.8745, lng: 75.3704 },
  { name: "Kanpur", state: "Uttar Pradesh", lat: 26.4499, lng: 80.3319 },
  { name: "Karimnagar", state: "Telangana", lat: 18.4386, lng: 79.1288 },
  { name: "Karnal", state: "Haryana", lat: 29.6857, lng: 76.9905 },
  { name: "Kochi", state: "Kerala", lat: 9.9312, lng: 76.2673 },
  { name: "Kohima", state: "Nagaland", lat: 25.6751, lng: 94.1086 },
  { name: "Kolhapur", state: "Maharashtra", lat: 16.705, lng: 74.2433 },
  { name: "Kollam", state: "Kerala", lat: 8.8932, lng: 76.6141 },
  { name: "Kota", state: "Rajasthan", lat: 25.2138, lng: 75.8648 },
  { name: "Kottayam", state: "Kerala", lat: 9.5916, lng: 76.5222 },
  { name: "Kozhikode", state: "Kerala", lat: 11.2588, lng: 75.7804 },
  { name: "Kurnool", state: "Andhra Pradesh", lat: 15.8281, lng: 78.0373 },
  { name: "Latur", state: "Maharashtra", lat: 18.4088, lng: 76.5604 },
  { name: "Leh", state: "Ladakh", lat: 34.1526, lng: 77.5771 },
  { name: "Lucknow", state: "Uttar Pradesh", lat: 26.8467, lng: 80.9462 },
  { name: "Ludhiana", state: "Punjab", lat: 30.901, lng: 75.8573 },
  { name: "Madurai", state: "Tamil Nadu", lat: 9.9252, lng: 78.1198 },
  { name: "Mangaluru", state: "Karnataka", lat: 12.9141, lng: 74.856 },
  { name: "Mathura", state: "Uttar Pradesh", lat: 27.4924, lng: 77.6737 },
  { name: "Meerut", state: "Uttar Pradesh", lat: 28.9845, lng: 77.7064 },
  { name: "Moradabad", state: "Uttar Pradesh", lat: 28.8386, lng: 78.7733 },
  { name: "Muzaffarpur", state: "Bihar", lat: 26.1209, lng: 85.3647 },
  { name: "Mysuru", state: "Karnataka", lat: 12.2958, lng: 76.6394 },
  { name: "Nagpur", state: "Maharashtra", lat: 21.1458, lng: 79.0882 },
  { name: "Nanded", state: "Maharashtra", lat: 19.1383, lng: 77.321 },
  { name: "Nashik", state: "Maharashtra", lat: 19.9975, lng: 73.7898 },
  { name: "Navi Mumbai", state: "Maharashtra", lat: 19.033, lng: 73.0297 },
  { name: "Nellore", state: "Andhra Pradesh", lat: 14.4426, lng: 79.9865 },
  { name: "Noida", state: "Uttar Pradesh", lat: 28.5355, lng: 77.391 },
  { name: "Panipat", state: "Haryana", lat: 29.3909, lng: 76.9635 },
  { name: "Patiala", state: "Punjab", lat: 30.3398, lng: 76.3869 },
  { name: "Patna", state: "Bihar", lat: 25.5941, lng: 85.1376 },
  { name: "Pimpri-Chinchwad", state: "Maharashtra", lat: 18.6298, lng: 73.7997 },
  { name: "Puducherry", state: "Puducherry", lat: 11.9416, lng: 79.8083 },
  { name: "Raipur", state: "Chhattisgarh", lat: 21.2514, lng: 81.6296 },
  { name: "Rajahmundry", state: "Andhra Pradesh", lat: 17.0005, lng: 81.804 },
  { name: "Rajkot", state: "Gujarat", lat: 22.3039, lng: 70.8022 },
  { name: "Ranchi", state: "Jharkhand", lat: 23.3441, lng: 85.3096 },
  { name: "Rohtak", state: "Haryana", lat: 28.8955, lng: 76.6066 },
  { name: "Rourkela", state: "Odisha", lat: 22.2604, lng: 84.8536 },
  { name: "Salem", state: "Tamil Nadu", lat: 11.6643, lng: 78.146 },
  { name: "Sangli", state: "Maharashtra", lat: 16.8524, lng: 74.5815 },
  { name: "Satara", state: "Maharashtra", lat: 17.6805, lng: 74.0183 },
  { name: "Shillong", state: "Meghalaya", lat: 25.5788, lng: 91.8933 },
  { name: "Shimla", state: "Himachal Pradesh", lat: 31.1048, lng: 77.1734 },
  { name: "Siliguri", state: "West Bengal", lat: 26.7271, lng: 88.3953 },
  { name: "Solapur", state: "Maharashtra", lat: 17.6599, lng: 75.9064 },
  { name: "Srinagar", state: "Jammu & Kashmir", lat: 34.0837, lng: 74.7973 },
  { name: "Surat", state: "Gujarat", lat: 21.1702, lng: 72.8311 },
  { name: "Thane", state: "Maharashtra", lat: 19.2183, lng: 72.9781 },
  { name: "Thiruvananthapuram", state: "Kerala", lat: 8.5241, lng: 76.9366 },
  { name: "Thrissur", state: "Kerala", lat: 10.5276, lng: 76.2144 },
  { name: "Tiruchirappalli", state: "Tamil Nadu", lat: 10.7905, lng: 78.7047 },
  { name: "Tirunelveli", state: "Tamil Nadu", lat: 8.7139, lng: 77.7567 },
  { name: "Tirupati", state: "Andhra Pradesh", lat: 13.6288, lng: 79.4192 },
  { name: "Udaipur", state: "Rajasthan", lat: 24.5854, lng: 73.7125 },
  { name: "Ujjain", state: "Madhya Pradesh", lat: 23.1765, lng: 75.7885 },
  { name: "Vadodara", state: "Gujarat", lat: 22.3072, lng: 73.1812 },
  { name: "Varanasi", state: "Uttar Pradesh", lat: 25.3176, lng: 82.9739 },
  { name: "Vasai-Virar", state: "Maharashtra", lat: 19.3919, lng: 72.8397 },
  { name: "Vellore", state: "Tamil Nadu", lat: 12.9165, lng: 79.1325 },
  { name: "Vijayawada", state: "Andhra Pradesh", lat: 16.5062, lng: 80.648 },
  { name: "Visakhapatnam", state: "Andhra Pradesh", lat: 17.6868, lng: 83.2185 },
  { name: "Warangal", state: "Telangana", lat: 17.9689, lng: 79.5941 },
];

export function searchIndianCities(query: string): IndianCity[] {
  const q = query.trim().toLowerCase();
  if (!q) return INDIAN_CITIES;
  return INDIAN_CITIES.filter(
    (c) =>
      c.name.toLowerCase().includes(q) || c.state.toLowerCase().includes(q)
  );
}

export function findNearestIndianCity(lat: number, lng: number): IndianCity {
  let best = INDIAN_CITIES[0];
  let bestDist = Infinity;
  const toRad = (d: number) => (d * Math.PI) / 180;
  for (const city of INDIAN_CITIES) {
    const dLat = toRad(city.lat - lat);
    const dLng = toRad(city.lng - lng);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat)) *
        Math.cos(toRad(city.lat)) *
        Math.sin(dLng / 2) ** 2;
    const dist = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    if (dist < bestDist) {
      bestDist = dist;
      best = city;
    }
  }
  return best;
}
