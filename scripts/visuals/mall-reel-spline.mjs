// A quintic minimum-jerk interpolant. Position and the next four derivatives
// agree at every join. Endpoint velocity and acceleration are explicit.
export function minimumJerkSpline(points,{startVelocity,endVelocity}={}) {
  if(points.length<2)throw Error('A flight spline needs at least two timed positions')
  const count=points.length-1,dimensions=points[0][1].length,size=count*6
  if(!dimensions||points.some(([t,p],i)=>!Number.isFinite(t)||(i>0&&t<=points[i-1][0])
    ||p.length!==dimensions||p.some(v=>!Number.isFinite(v))))throw Error('Invalid timed flight positions')
  for(const velocity of [startVelocity,endVelocity])if(velocity&&(velocity.length!==dimensions||velocity.some(v=>!Number.isFinite(v))))
    throw Error('Invalid flight endpoint velocity')
  const matrix=Array.from({length:size},()=>new Float64Array(size+dimensions))
  const factorial=(n,d)=>{let value=1;for(let i=0;i<d;i++)value*=n-i;return value}
  let row=0
  function constraint(segment,derivative,u,scale=1) {
    const h=points[segment+1][0]-points[segment][0]
    for(let k=derivative;k<6;k++)matrix[row][segment*6+k]+=scale*factorial(k,derivative)*u**(k-derivative)/h**derivative
  }
  function value(vector){for(let axis=0;axis<dimensions;axis++)matrix[row][size+axis]=vector[axis];row++}
  const zero=Array(dimensions).fill(0)
  for(let i=0;i<count;i++){
    constraint(i,0,0);value(points[i][1]);constraint(i,0,1);value(points[i+1][1])
  }
  for(let i=0;i<count-1;i++)for(let d=1;d<=4;d++){
    constraint(i,d,1);constraint(i+1,d,0,-1);value(zero)
  }
  const secant=i=>points[i][1].map((v,axis)=>(points[i+1][1][axis]-v)/(points[i+1][0]-points[i][0]))
  constraint(0,1,0);value(startVelocity||secant(0));constraint(0,2,0);value(zero)
  constraint(count-1,1,1);value(endVelocity||secant(count-1));constraint(count-1,2,1);value(zero)
  for(let column=0;column<size;column++){
    let pivot=column
    for(let i=column+1;i<size;i++)if(Math.abs(matrix[i][column])>Math.abs(matrix[pivot][column]))pivot=i
    if(Math.abs(matrix[pivot][column])<1e-12)throw Error('Degenerate flight spline')
    ;[matrix[column],matrix[pivot]]=[matrix[pivot],matrix[column]]
    const divisor=matrix[column][column]
    for(let j=column;j<size+dimensions;j++)matrix[column][j]/=divisor
    for(let i=column+1;i<size;i++){
      const factor=matrix[i][column];if(!factor)continue
      for(let j=column;j<size+dimensions;j++)matrix[i][j]-=factor*matrix[column][j]
    }
  }
  const solution=Array.from({length:size},()=>Array(dimensions).fill(0))
  for(let i=size-1;i>=0;i--)for(let axis=0;axis<dimensions;axis++){
    let v=matrix[i][size+axis]
    for(let j=i+1;j<size;j++)v-=matrix[i][j]*solution[j][axis]
    solution[i][axis]=v
  }
  function sample(seconds,derivative=0) {
    const t=Math.max(points[0][0],Math.min(points.at(-1)[0],seconds))
    let segment=points.findIndex((p,i)=>i<count&&t>=p[0]&&t<points[i+1][0]);if(segment<0)segment=count-1
    const h=points[segment+1][0]-points[segment][0],u=(t-points[segment][0])/h
    return Array.from({length:dimensions},(_,axis)=>{
      let value=0
      for(let k=5;k>=derivative;k--)value=value*u+solution[segment*6+k][axis]*factorial(k,derivative)
      return value/h**derivative
    })
  }
  return {sample}
}
