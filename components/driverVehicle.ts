// Vehicle details a customer uses to know whether their load fits and to find the
// right vehicle. Only details an admin has checked are ever shown to customers.
export type VehicleType = 'saloon' | 'suv' | 'minivan' | 'pickup' | 'tricycle' | 'motorcycle';
export type DriverVehicle = {vehicle_type: VehicleType; make_model: string; colour: string; plate_number: string};
export const vehicleTypes: {value: VehicleType; label: string; hint: string}[] = [
  {value: 'saloon', label: 'Saloon car', hint: 'Small boot: bags and 1 to 2 medium boxes'},
  {value: 'suv', label: 'SUV / Jeep', hint: 'Bigger boot: travel boxes'},
  {value: 'minivan', label: 'Minivan / Bus', hint: 'Many people or many boxes'},
  {value: 'pickup', label: 'Pickup / Truck', hint: 'Large or heavy loads'},
  {value: 'tricycle', label: 'Tricycle (Keke)', hint: 'Short trips, small loads'},
  {value: 'motorcycle', label: 'Motorcycle', hint: 'Small parcels only'},
];
export const vehicleTypeLabel = (value: string) => vehicleTypes.find(item => item.value === value)?.label || '';
// "Silver Toyota Sienna · Minivan / Bus"
export function vehicleSummary(vehicle: DriverVehicle) {
  return `${vehicle.colour} ${vehicle.make_model} · ${vehicleTypeLabel(vehicle.vehicle_type)}`;
}
export const tidyPlate = (raw: string) => raw.toUpperCase().replace(/\s+/g, ' ').trim();
export const plateLooksRight = (raw: string) => /^[A-Z0-9][A-Z0-9 -]{2,13}[A-Z0-9]$/.test(tidyPlate(raw));
// Distances come rounded to 100 m. Under 1 km they are shown in metres.
export function distanceText(km: number, approximate: boolean) {
  const base = !Number.isFinite(km) || km < 0.1 ? 'Less than 100 m away' : km < 1 ? `About ${Math.round(km * 10) * 100} m away` : `About ${km.toFixed(1)} km away`;
  return approximate ? `${base} (approximate)` : base;
}
// A short, honest description of the space, for the tag under each driver.
const spaceTags: Record<VehicleType, string> = {saloon: 'Saloon · small boot', suv: 'SUV · big boot', minivan: 'Minivan · lots of space', pickup: 'Pickup · heavy loads', tricycle: 'Keke · small loads', motorcycle: 'Motorcycle · parcels only'};
export const vehicleSpaceTag = (type: VehicleType) => spaceTags[type] || '';
export const hasBigBoot = (type?: VehicleType) => type === 'suv' || type === 'minivan' || type === 'pickup';
// "Toyota Matrix · Silver"
export const vehicleLine = (vehicle: DriverVehicle) => `${vehicle.make_model} · ${vehicle.colour}`;
