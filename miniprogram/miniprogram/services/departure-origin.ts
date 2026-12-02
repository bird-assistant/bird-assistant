export type DeparturePoint={latitude:number;longitude:number};

/** Preserve the private origin; public sighting precision is a separate contract. */
export function departurePoint(point:DeparturePoint):DeparturePoint|null{
  if(!Number.isFinite(point.latitude)||!Number.isFinite(point.longitude)||Math.abs(point.latitude)>90||Math.abs(point.longitude)>180)return null;
  return {latitude:point.latitude,longitude:point.longitude};
}

export function departureAccuracy(value:unknown):number|null{
  return typeof value==='number'&&Number.isFinite(value)&&value>0?Math.ceil(value):null;
}
