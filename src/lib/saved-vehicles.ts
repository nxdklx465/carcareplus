import type { CarType, SavedVehicle } from '@/types/booking';
import { normalizePhone } from './date-utils';

const SAVED_VEHICLES_KEY = 'lek_carcare_saved_vehicles_v1';
const MAX_SAVED_VEHICLES = 5;

export function listSavedVehicles(): SavedVehicle[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_VEHICLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as SavedVehicle[];
  } catch {
    return [];
  }
}

export function upsertSavedVehicle(input: {
  nickname: string;
  phone: string;
  car_type: CarType;
  car_model?: string;
  license_plate?: string;
}): SavedVehicle[] {
  if (typeof window === 'undefined') return [];
  const cleanPhone = normalizePhone(input.phone);
  const cleanPlate = (input.license_plate ?? '').trim();
  const cleanModel = (input.car_model ?? '').trim();
  const cleanName = input.nickname.trim();
  if (!cleanName || !cleanPhone) return listSavedVehicles();

  const existing = listSavedVehicles();
  const matchIdx = existing.findIndex(
    (v) =>
      normalizePhone(v.phone) === cleanPhone &&
      ((cleanPlate && v.license_plate.toLowerCase() === cleanPlate.toLowerCase()) ||
        (!cleanPlate && v.car_type === input.car_type && v.car_model === cleanModel)),
  );

  const entry: SavedVehicle = {
    id: matchIdx >= 0 ? existing[matchIdx].id : `veh-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    nickname: cleanName,
    phone: cleanPhone,
    car_type: input.car_type,
    car_model: cleanModel,
    license_plate: cleanPlate,
    updated_at: new Date().toISOString(),
  };

  const next = [entry, ...existing.filter((_, i) => i !== matchIdx)].slice(0, MAX_SAVED_VEHICLES);
  try {
    window.localStorage.setItem(SAVED_VEHICLES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function removeSavedVehicle(id: string): SavedVehicle[] {
  if (typeof window === 'undefined') return [];
  const next = listSavedVehicles().filter((v) => v.id !== id);
  try {
    window.localStorage.setItem(SAVED_VEHICLES_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}
