// A plain dark Google map for the plan screens in dark mode (greys only, so
// the black-and-white look holds). Light mode uses Google's own style.
export const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#1d1d1f' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9a9aa0' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1d1d1f' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#3a3a3e' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#c7c7cc' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#242426' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#202522' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2c2c2e' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#1d1d1f' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3a3a3c' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#8e8e93' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#262628' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0e1622' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#5b6470' }] },
];
