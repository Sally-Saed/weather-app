// ===== الإعدادات =====
// نستخدم Open-Meteo: واجهة API مجانية ولا تحتاج مفتاح (API key)
const GEO_URL     = "https://geocoding-api.open-meteo.com/v1/search";
const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";

const HISTORY_KEY = "searchHistory";
const MAX_HISTORY = 10;

// رموز حالة الطقس: [الوصف, أيقونة النهار, أيقونة الليل (اختيارية)]
const WEATHER_CODES = {
  0:  ["صافٍ", "☀️", "🌙"],
  1:  ["غالباً صافٍ", "🌤️", "🌙"],
  2:  ["غائم جزئياً", "⛅", "☁️"],
  3:  ["غائم", "☁️"],
  45: ["ضباب", "🌫️"],
  48: ["ضباب كثيف", "🌫️"],
  51: ["رذاذ خفيف", "🌦️"],
  53: ["رذاذ متوسط", "🌦️"],
  55: ["رذاذ كثيف", "🌦️"],
  56: ["رذاذ متجمد", "🌧️"],
  57: ["رذاذ متجمد كثيف", "🌧️"],
  61: ["مطر خفيف", "🌧️"],
  63: ["مطر متوسط", "🌧️"],
  65: ["مطر غزير", "🌧️"],
  66: ["مطر متجمد", "🌧️"],
  67: ["مطر متجمد غزير", "🌧️"],
  71: ["ثلج خفيف", "❄️"],
  73: ["ثلج متوسط", "❄️"],
  75: ["ثلج كثيف", "❄️"],
  77: ["حبيبات ثلج", "❄️"],
  80: ["زخات مطر خفيفة", "🌦️"],
  81: ["زخات مطر متوسطة", "🌧️"],
  82: ["زخات مطر عنيفة", "🌧️"],
  85: ["زخات ثلج خفيفة", "🌨️"],
  86: ["زخات ثلج كثيفة", "🌨️"],
  95: ["عاصفة رعدية", "⛈️"],
  96: ["عاصفة رعدية مع برَد", "⛈️"],
  99: ["عاصفة رعدية مع برَد كثيف", "⛈️"]
};

// ===== عناصر الصفحة =====
const form         = document.getElementById("search-form");
const input        = document.getElementById("city-input");
const searchBtn    = document.getElementById("search-btn");
const historyList  = document.getElementById("history-list");
const historyEmpty = document.getElementById("history-empty");
const clearBtn     = document.getElementById("clear-history");
const statusEl     = document.getElementById("status");
const card         = document.getElementById("weather-card");

// ===== التخزين المحلي (localStorage) =====
function loadData(key, defaultValue) {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : defaultValue;
  } catch (error) {
    return defaultValue;          // في حال كانت البيانات تالفة أو التخزين غير متاح
  }
}

function saveData(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error("تعذر الحفظ:", error.message);
  }
}

function saveSearch(city) {
  let history = loadData(HISTORY_KEY, []);
  // أضف في البداية وتجنّب التكرار
  history = history.filter(function (h) { return h.toLowerCase() !== city.toLowerCase(); });
  history.unshift(city);
  // احتفظ بآخر 10 عمليات بحث فقط
  history = history.slice(0, MAX_HISTORY);
  saveData(HISTORY_KEY, history);
}

function renderHistory() {
  const history = loadData(HISTORY_KEY, []);
  historyList.textContent = "";

  history.forEach(function (city) {
    const li  = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.textContent = city;
    li.appendChild(btn);
    historyList.appendChild(li);
  });

  historyEmpty.hidden = history.length > 0;
  clearBtn.hidden = history.length === 0;
}

// ===== جلب البيانات (Fetch API) =====
async function fetchJSON(url) {
  const response = await fetch(url);
  // fetch لا ترفض عند أخطاء HTTP، لذلك نفحص response.ok بأنفسنا
  if (!response.ok) {
    throw new Error("تعذر جلب بيانات الطقس (رمز الخطأ " + response.status + ").");
  }
  return await response.json();
}

function describeWeather(code, isDay) {
  const item = WEATHER_CODES[code] || ["حالة غير معروفة", "🌡️"];
  const icon = (isDay === 0 && item[2]) ? item[2] : item[1];
  return { description: item[0], icon: icon };
}

async function getWeather(cityName) {
  // الخطوة 1: تحويل اسم المدينة إلى إحداثيات
  const geoUrl = GEO_URL + "?name=" + encodeURIComponent(cityName) +
                 "&count=1&language=ar&format=json";
  const geo = await fetchJSON(geoUrl);

  if (!geo.results || geo.results.length === 0) {
    throw new Error("لم يتم العثور على المدينة. تأكد من كتابة الاسم بشكل صحيح.");
  }
  const place = geo.results[0];

  // الخطوة 2: جلب الطقس الحالي بالإحداثيات
  const weatherUrl = WEATHER_URL +
    "?latitude=" + place.latitude +
    "&longitude=" + place.longitude +
    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day" +
    "&wind_speed_unit=kmh&timezone=auto";
  const data = await fetchJSON(weatherUrl);

  // الخطوة 3: استخراج البيانات المفيدة فقط
  const c = data.current;
  const info = describeWeather(c.weather_code, c.is_day);

  return {
    city:        place.name,
    country:     place.country || "",
    temp:        Math.round(c.temperature_2m),
    feelsLike:   Math.round(c.apparent_temperature),
    humidity:    c.relative_humidity_2m,
    wind:        Math.round(c.wind_speed_10m),
    description: info.description,
    icon:        info.icon
  };
}

// ===== عرض النتائج =====
function showLoading() {
  card.hidden = true;
  statusEl.className = "status";
  statusEl.textContent = "";
  const spinner = document.createElement("span");
  spinner.className = "spinner";
  const text = document.createElement("span");
  text.textContent = "جارٍ تحميل بيانات الطقس...";
  statusEl.append(spinner, text);
  statusEl.hidden = false;
}

function showError(message) {
  card.hidden = true;
  statusEl.className = "status error";
  statusEl.textContent = message;
  statusEl.hidden = false;
}

function showWeather(w) {
  statusEl.hidden = true;
  document.getElementById("w-city").textContent =
    w.country ? w.city + "، " + w.country : w.city;
  document.getElementById("w-desc").textContent     = w.description;
  document.getElementById("w-icon").textContent     = w.icon;
  document.getElementById("w-temp").textContent     = w.temp;
  document.getElementById("w-feels").textContent    = w.feelsLike;
  document.getElementById("w-humidity").textContent = w.humidity;
  document.getElementById("w-wind").textContent     = w.wind;
  card.hidden = false;
}

// ===== البحث =====
async function search(rawCity) {
  const city = rawCity.trim();

  if (city === "") {
    showError("الرجاء كتابة اسم المدينة أولاً.");
    input.focus();
    return;
  }

  searchBtn.disabled = true;
  showLoading();

  try {
    const weather = await getWeather(city);
    showWeather(weather);
    saveSearch(weather.city);
    renderHistory();
  } catch (error) {
    if (error.name === "TypeError") {
      // أخطاء الشبكة (انقطاع الإنترنت وغيره)
      showError("تعذر الاتصال بالإنترنت. تحقق من اتصالك وحاول مرة أخرى.");
    } else {
      showError(error.message);
    }
  } finally {
    searchBtn.disabled = false;
  }
}

// ===== الأحداث =====
form.addEventListener("submit", function (e) {
  e.preventDefault();
  search(input.value);
});

// الضغط على مدينة من السجل
historyList.addEventListener("click", function (e) {
  const btn = e.target.closest(".chip");
  if (!btn) return;
  input.value = btn.textContent;
  search(btn.textContent);
});

// مسح السجل
clearBtn.addEventListener("click", function () {
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
});

// ===== عند فتح الصفحة =====
renderHistory();
const savedHistory = loadData(HISTORY_KEY, []);
if (savedHistory.length > 0) {
  input.value = savedHistory[0];
  search(savedHistory[0]);       // عرض طقس آخر مدينة تم البحث عنها
}
