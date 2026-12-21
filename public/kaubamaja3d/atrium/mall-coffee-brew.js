export const COFFEE_BREW = Object.freeze({start:1.05,end:3.7,take:4});

// The button press precedes extraction; flow stops before the cup is lifted.
export function coffeeBrew(age){
  const {start,end}=COFFEE_BREW;
  return {
    fill:Math.max(0,Math.min(1,(age-start)/(end-start))),
    flow:Math.max(0,Math.min(1,(age-start)/.12,(end-age)/.18)),
  };
}
