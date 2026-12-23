// Where the API lives. Set VITE_API_BASE in Vercel to override the live address.
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
export const API_BASE = import.meta.env?.VITE_API_BASE || (local ? 'http://localhost:5000/api' : 'https://kairos-final.onrender.com/api');
