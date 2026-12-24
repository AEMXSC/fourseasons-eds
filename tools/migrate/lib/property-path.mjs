// Record path of a property from its fourseasons.com URL segment. The curated hero record
// /properties/tokyo (read by SC Studio, the Next.js site and the guest app) is the Otemachi hotel,
// so Otemachi's pages merge into it, and the hotel at fourseasons.com/tokyo/ (Marunouchi) gets its
// own record. Every other property's record slug is its URL segment.
const RECORD_SLUG = { otemachi: 'tokyo', tokyo: 'marunouchi' };

export const propertyRecordPath = (segment) => `/properties/${RECORD_SLUG[segment] || segment}`;
