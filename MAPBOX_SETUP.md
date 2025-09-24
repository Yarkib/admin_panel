# 🗺️ Mapbox Setup Instructions

## 🚨 **Map Not Loading? Here's How to Fix It**

The map preview requires a valid Mapbox access token. The current token in your `.env` file is a demo token that doesn't work.

## 📋 **Step-by-Step Setup (5 minutes)**

### **1. Get Free Mapbox Account**
- Go to [mapbox.com](https://www.mapbox.com)
- Click "Sign up" 
- Create free account (no credit card required)
- **Free tier**: 100,000 map loads per month

### **2. Create Access Token**
- After signup, go to [Account → Access Tokens](https://account.mapbox.com/access-tokens/)
- Click "Create a token"
- **Name**: "Route Admin Panel" 
- **Scopes**: Keep default scopes (all checked)
- Click "Create token"
- **Copy the token** (starts with `pk.`)

### **3. Update Your Environment**
Replace the token in your `.env` file:

```bash
# Replace this line in .env:
VITE_MAPBOX_ACCESS_TOKEN=pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw

# With your new token:
VITE_MAPBOX_ACCESS_TOKEN=pk.eyJ1IjoieW91ci11c2VybmFtZSIsImEiOiJjbGV...
```

### **4. Restart Development Server**
```bash
# Stop current server (Ctrl+C)
# Then restart:
npm run dev
```

## ✅ **What You'll Get After Setup**

- **🗺️ Interactive maps** with satellite/terrain imagery
- **📍 Clickable POI markers** with hover effects and popups  
- **🛣️ Route path overlay** showing your actual GPX track
- **🎯 Professional styling** with outdoor/terrain theme
- **⚡ Smooth interactions** - zoom, pan, click functionality

## 🛡️ **Fallback System Already Working**

Even without Mapbox token, you'll see:
- **📊 Static SVG route overview** with all POIs
- **🎨 Color-coded markers** by category  
- **📏 Route path visualization**
- **📋 Complete POI information**

## 🆓 **Cost Information**

- **Free tier**: 100,000 map loads/month
- **Typical usage**: ~10-50 loads per route upload
- **More than enough** for admin panel usage
- **No credit card required** for free tier

## 🔧 **Troubleshooting**

### **Map still not loading?**
1. Check browser console for errors (F12)
2. Verify token starts with `pk.`
3. Ensure no extra spaces in `.env` file
4. Restart dev server after token change

### **Token invalid error?**
1. Regenerate token at mapbox.com
2. Check token scopes include map access
3. Verify account is active

### **Internet connectivity?**
The static SVG fallback will always work offline and shows all your POIs clearly.

## 🎯 **Result**

Once setup, your route admin panel will have **professional-grade interactive maps** showing your route with all waypoints and POIs beautifully visualized! 🚗🗺️✨

**Time to setup**: ~5 minutes  
**Cost**: Free  
**Benefit**: Professional interactive route planning