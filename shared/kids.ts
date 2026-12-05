export interface Kid {
  id: string
  name: string
  age: number
  country: string
  lat: number
  lon: number
  greeting: string
  speak?: string
  speechLang: string
  language: string
}

export const KIDS: Kid[] = [
  { id: 'mateo', name: 'Mateo', age: 6, country: 'MX', lat: 19, lon: -99, greeting: '¡Feliz Navidad!', speechLang: 'es-MX', language: 'es' },
  { id: 'yuki', name: 'Yuki', age: 7, country: 'JP', lat: 36, lon: 140, greeting: 'Meri Kurisumasu!', speak: 'メリークリスマス', speechLang: 'ja-JP', language: 'ja' },
  { id: 'lukas', name: 'Lukas', age: 8, country: 'DE', lat: 52, lon: 13, greeting: 'Frohe Weihnachten!', speechLang: 'de-DE', language: 'de' },
  { id: 'ingrid', name: 'Ingrid', age: 5, country: 'NO', lat: 60, lon: 11, greeting: 'God jul!', speechLang: 'nb-NO', language: 'no' },
  { id: 'aroha', name: 'Aroha', age: 6, country: 'NZ', lat: -41, lon: 175, greeting: 'Meri Kirihimete!', speechLang: 'mi-NZ', language: 'mi' },
  { id: 'davi', name: 'Davi', age: 7, country: 'BR', lat: -15, lon: -48, greeting: 'Feliz Natal!', speechLang: 'pt-BR', language: 'pt' },
  { id: 'chloe', name: 'Chloé', age: 6, country: 'FR', lat: 49, lon: 2, greeting: 'Joyeux Noël!', speechLang: 'fr-FR', language: 'fr' },
  { id: 'giulia', name: 'Giulia', age: 8, country: 'IT', lat: 42, lon: 12, greeting: 'Buon Natale!', speechLang: 'it-IT', language: 'it' },
  { id: 'bea', name: 'Bea', age: 5, country: 'PH', lat: 15, lon: 121, greeting: 'Maligayang Pasko!', speechLang: 'fil-PH', language: 'fil' },
  { id: 'amani', name: 'Amani', age: 7, country: 'KE', lat: -1, lon: 37, greeting: 'Krismasi Njema!', speechLang: 'sw-KE', language: 'sw' },
  { id: 'emma', name: 'Emma', age: 6, country: 'US', lat: 39, lon: -77, greeting: 'Merry Christmas!', speechLang: 'en-US', language: 'en' },
  { id: 'saanvi', name: 'Saanvi', age: 8, country: 'IN', lat: 28, lon: 77, greeting: 'Shubh Krismas!', speak: 'शुभ क्रिसमस', speechLang: 'hi-IN', language: 'hi' },
  { id: 'minjun', name: 'Min-jun', age: 7, country: 'KR', lat: 37.5, lon: 127, greeting: 'Meri Keuriseumaseu!', speak: '메리 크리스마스', speechLang: 'ko-KR', language: 'ko' },
  { id: 'olli', name: 'Olli', age: 6, country: 'FI', lat: 60, lon: 25, greeting: 'Hyvää joulua!', speechLang: 'fi-FI', language: 'fi' },
  { id: 'daan', name: 'Daan', age: 8, country: 'NL', lat: 52, lon: 5, greeting: 'Vrolijk kerstfeest!', speechLang: 'nl-NL', language: 'nl' },
  { id: 'mei', name: 'Mei', age: 7, country: 'CN', lat: 40, lon: 116, greeting: 'Shèngdàn kuàilè!', speak: '圣诞快乐', speechLang: 'zh-CN', language: 'zh' },
]
