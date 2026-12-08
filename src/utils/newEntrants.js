// Rows whose id wasn't in the previous top list. None on the first load (prevIds === null),
// so opening the page doesn't play the sound; rows that only change position don't count.
export const newEntrants = (prevIds, rows) => (prevIds ? rows.filter((r) => !prevIds.has(r.id)) : [])
