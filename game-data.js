import { readFileSync } from "node:fs";
import vm from "node:vm";

const context = { window: {} };
vm.createContext(context);
vm.runInContext(readFileSync(new URL("./public/destinations.js", import.meta.url), "utf8"), context);
vm.runInContext(readFileSync(new URL("./public/places.js", import.meta.url), "utf8"), context);

const places = context.window.PLACES || {};
const hotels = context.window.HOTELS || {};
const countries = (context.window.DESTINATIONS || []).filter((country) => places[country.id]);

export const COUNTRIES = countries;
export const PLACES = places;
export const HOTELS = hotels;
export const COUNTRY_IDS = new Set(countries.map((country) => country.id));

export function countryDeck(filters) {
  const maxBudget = Number(filters?.maxBudget) || 3;
  const maxFlight = Number(filters?.maxFlight) || 99;
  return countries
    .filter((country) => country.budget <= maxBudget && country.flightHours <= maxFlight)
    .map((country) => country.id);
}

export function placeDeck(countryId) {
  return (places[countryId] || []).map((place) => place.id);
}

export function hotelDeck(placeId) {
  return (hotels[placeId] || []).map((hotel) => hotel.id);
}

export function placeBelongs(countryId, placeId) {
  return placeDeck(countryId).includes(placeId);
}

export function hotelBelongs(placeId, hotelId) {
  return hotelDeck(placeId).includes(hotelId);
}
