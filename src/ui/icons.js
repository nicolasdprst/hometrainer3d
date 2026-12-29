import {
  Activity, ArrowLeft, ArrowRight, Bike, CalendarDays, ChartNoAxesCombined, Clock3, Download, Flame, History, Home, Pencil, Trash2, Trophy, UserRoundPlus, Bluetooth, BluetoothConnected, Camera,
  Check, ChevronRight, Cloud, CloudFog, CloudRain, CloudOff, CloudCheck, Flag, Gamepad2,
  Gauge, Heart, LogOut, Maximize, Minus, MoonStar, Mountain,
  MountainSnow, Pause, Play, Plus, RefreshCw, Route, Settings, Snowflake,
  Sun, Sunrise, Sunset, Timer, Trees, TrendingUp, UserRound, UsersRound, Volume2, VolumeX, Waves, Wind, X, Zap,
  Minimize, createElement,
} from 'lucide'

const icons = {
  Activity, ArrowLeft, ArrowRight, Bike, CalendarDays, ChartNoAxesCombined, Clock3, Download, Flame, History, Home, Pencil, Trash2, Trophy, UserRoundPlus, Bluetooth, BluetoothConnected, Camera,
  Check, ChevronRight, Cloud, CloudFog, CloudRain, CloudOff, CloudCheck, Flag, Gamepad2,
  Gauge, Heart, LogOut, Maximize, Minus, MoonStar, Mountain,
  MountainSnow, Pause, Play, Plus, RefreshCw, Route, Settings, Snowflake,
  Sun, Sunrise, Sunset, Timer, Trees, TrendingUp, UserRound, UsersRound, Volume2, VolumeX, Waves, Wind, X, Zap, Minimize,
}

const svg = new Map()
export function icon(name) {
  if (!svg.has(name)) svg.set(name, createElement(icons[name], {
    'aria-hidden': 'true', 'stroke-width': 1.9, class: 'icon icon-' + name,
  }).outerHTML)
  return svg.get(name)
}

export function logo() {
  return `<span class="logo" role="img" aria-label="COL."><svg viewBox="0 0 718 269" aria-hidden="true">
    <path fill="currentColor" d="M219 33a133 133 0 1 0 0 202l-28-37a86 86 0 1 1 0-128ZM497 4h47v207h98v49H497Z"/><ellipse cx="347" cy="134" rx="109" ry="113" fill="none" stroke="currentColor" stroke-width="43"/><path d="M359 26C301 109 414 77 406 119S263 155 309 228" fill="none" stroke="currentColor" stroke-width="16"/>
    <circle cx="690" cy="225" r="27" fill="var(--apricot)"/>
  </svg></span>`
}
