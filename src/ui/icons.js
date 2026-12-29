import {
  Activity, ArrowLeft, ArrowRight, Bike, CalendarDays, ChartNoAxesCombined, Clock3, Download, Flame, History, Home, Pencil, Trash2, Trophy, UserRoundPlus, Bluetooth, BluetoothConnected, Camera,
  Check, ChevronRight, Cloud, CloudFog, CloudRain, CloudOff, CloudCheck, Flag, Gamepad2,
  Gauge, Heart, LogOut, Maximize, Minus, MoonStar, Mountain,
  MountainSnow, Pause, Play, Plus, RefreshCw, Route, Settings, Snowflake,
  Sun, Sunrise, Sunset, Timer, Trees, TrendingUp, UserRound, UsersRound, Waves, Wind, X, Zap,
  Minimize, createElement,
} from 'lucide'

const icons = {
  Activity, ArrowLeft, ArrowRight, Bike, CalendarDays, ChartNoAxesCombined, Clock3, Download, Flame, History, Home, Pencil, Trash2, Trophy, UserRoundPlus, Bluetooth, BluetoothConnected, Camera,
  Check, ChevronRight, Cloud, CloudFog, CloudRain, CloudOff, CloudCheck, Flag, Gamepad2,
  Gauge, Heart, LogOut, Maximize, Minus, MoonStar, Mountain,
  MountainSnow, Pause, Play, Plus, RefreshCw, Route, Settings, Snowflake,
  Sun, Sunrise, Sunset, Timer, Trees, TrendingUp, UserRound, UsersRound, Waves, Wind, X, Zap, Minimize,
}

const svg = new Map()
export function icon(name) {
  if (!svg.has(name)) svg.set(name, createElement(icons[name], {
    'aria-hidden': 'true', 'stroke-width': 1.9, class: 'icon icon-' + name,
  }).outerHTML)
  return svg.get(name)
}

export function logo() {
  return `<span class="logo" aria-label="VeloSim">
    <svg viewBox="0 0 62 44" fill="currentColor" aria-hidden="true">
      <path d="M1 4h13l9 23L40 4h13L27 40H15L1 4Z"/>
      <path d="M19 4h15l-10 14Z" opacity=".8"/>
      <path d="M48 18h12L44 40H32Z"/>
    </svg><span>Velo<span>Sim</span></span>
  </span>`
}
