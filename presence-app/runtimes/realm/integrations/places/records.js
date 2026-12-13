export const houseRecords = [
  {id: "waterline", artist: "Iris Vale", title: "Waterline", edition: "Low Water Editions · LW 004"},
  {id: "room-tone", artist: "Pale Current", title: "Room Tone", edition: "Acetate study · PC 02"},
  {id: "blue-hour", artist: "Mara Sol", title: "Blue Hour", edition: "Night Index · NI 17"},
  {id: "daymark", artist: "Iris Vale", title: "Daymark", edition: "Low Water Editions · LW 011"},
];
export const defaultFavourites=[houseRecords[0],houseRecords[1],houseRecords[2]];
export function jacketURL(record){return '/ballroom/rooms/listening/jackets/'+record.id+'.webp';}
