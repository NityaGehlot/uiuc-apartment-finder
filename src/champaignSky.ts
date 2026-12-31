import type { Settings, SkyPhase } from "./appSettings.ts";

const LATITUDE = 40.11;
const LONGITUDE = -88.23;
/** Noon on January 1, 2000 (UTC), which the sun's position is counted from. */
const START_MS = Date.UTC(2000, 0, 1, 12);
const DAY_MS = 86_400_000;
/** The sky has sunrise or sunset colors while the sun is within this many degrees of the horizon. */
const GLOW_DEGREES = 6;
const CHECK_EVERY_MS = 60_000;

/** What the sky over Champaign looks like at a moment, from how high the sun is there. */
export function skyAt(time: Date): SkyPhase {
  const { height, isMorning } = sunOverChampaign(time);
  if (height > GLOW_DEGREES) {
    return "day";
  }
  if (height < -GLOW_DEGREES) {
    return "night";
  }
  return isMorning ? "sunrise" : "sunset";
}

/**
 * The sun's height above Champaign's horizon in degrees, with the Astronomical Almanac's short formula
 * (good to well under a degree). Working from the sun itself means daylight saving time doesn't matter.
 */
function sunOverChampaign(time: Date): { height: number; isMorning: boolean } {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const days = (time.getTime() - START_MS) / DAY_MS;
  const anomaly = radians(357.529 + 0.98560028 * days);
  const longitude = radians(280.459 + 0.98564736 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly));
  const tilt = radians(23.439);
  const rightAscension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude));
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  const siderealDegrees = (18.697374558 + 24.06570982441908 * days) * 15;
  /** How far past its highest point the sun is; negative (sine below zero) before local noon. */
  const hourAngle = radians(siderealDegrees + LONGITUDE) - rightAscension;
  const latitude = radians(LATITUDE);
  const height = Math.asin(Math.sin(latitude) * Math.sin(declination) + Math.cos(latitude) * Math.cos(declination) * Math.cos(hourAngle));
  return { height: (height * 180) / Math.PI, isMorning: Math.sin(hourAngle) < 0 };
}

/** Keeps the page's sky (src/skyline.css) matching Champaign's, or the one picked in Settings. */
export function followSky(settings: Settings, now: () => Date = () => new Date()): { update: () => void } {
  const update = () => {
    const { sky } = settings.all();
    document.body.dataset.sky = sky === "auto" ? skyAt(now()) : sky;
  };
  settings.onChange(update);
  setInterval(update, CHECK_EVERY_MS);
  update();
  return { update };
}
