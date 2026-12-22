(function(root){
 'use strict';
 const RAD=Math.PI/180;
 const EARTH=6371008.8;
 const valid=(n)=>Number.isFinite(Number(n));
 function latLng(point){
  if(Array.isArray(point))return {lat:Number(point[0]),lng:Number(point[1])};
  if(point&&valid(point.lat)&&(valid(point.lng)||valid(point.lon)))return {lat:Number(point.lat),lng:Number(point.lng??point.lon)};
  return null;
 }
 function distanceMeters(a,b){
  a=latLng(a);b=latLng(b);if(!a||!b)return Infinity;
  const dy=(b.lat-a.lat)*RAD,dx=(b.lng-a.lng)*RAD;
  const z=Math.sin(dy/2)**2+Math.cos(a.lat*RAD)*Math.cos(b.lat*RAD)*Math.sin(dx/2)**2;
  return 2*EARTH*Math.asin(Math.min(1,Math.sqrt(z)));
 }
 function xy(point,origin){
  point=latLng(point);origin=latLng(origin);
  return {x:(point.lng-origin.lng)*111320*Math.cos(origin.lat*RAD),y:(point.lat-origin.lat)*110540};
 }
 function insidePolygon(point,coords){
  const p=latLng(point);if(!p||!Array.isArray(coords)||coords.length<3)return false;
  let inside=false;
  for(let i=0,j=coords.length-1;i<coords.length;j=i++){
   const a=latLng(coords[i]),b=latLng(coords[j]);
   if(!a||!b)continue;
   if(((a.lat>p.lat)!==(b.lat>p.lat)) && p.lng < (b.lng-a.lng)*(p.lat-a.lat)/(b.lat-a.lat)+a.lng)inside=!inside;
  }
  return inside;
 }
 function ellipsePoints(shape,n=96){
  const o=latLng(shape.center);if(!o)return [];
  const rx=Number(shape.radiusX)||0,ry=Number(shape.radiusY)||0;
  if(rx<=0||ry<=0)return [];
  const cos=Math.max(0.0001,Math.cos(o.lat*RAD)),points=[];
  for(let i=0;i<n;i++){
   const theta=Math.PI*2*i/n;
   points.push([o.lat+ry*Math.sin(theta)/110540,o.lng+rx*Math.cos(theta)/(111320*cos)]);
  }
  return points;
 }
 function containsPoint(selection,point){
  if(!selection)return true;
  if(selection.kind==='circle')return distanceMeters(point,selection.center)<=Number(selection.radius);
  if(selection.kind==='ellipse'){
   const o=latLng(selection.center),p=latLng(point);
   if(!o||!p||!(selection.radiusX>0)||!(selection.radiusY>0))return false;
   const d=xy(p,o);
   return (d.x/selection.radiusX)**2+(d.y/selection.radiusY)**2<=1+1e-9;
  }
  if(selection.kind==='polygon')return insidePolygon(point,selection.points||[]);
  return false;
 }
 function segmentDistanceMeters(point,a,b){
  const A=xy(a,point),B=xy(b,point);
  const dx=B.x-A.x,dy=B.y-A.y,length2=dx*dx+dy*dy;
  const t=length2>0?Math.max(0,Math.min(1,-(A.x*dx+A.y*dy)/length2)):0;
  return Math.hypot(A.x+t*dx,A.y+t*dy);
 }
 function distanceToBoundaryMeters(point,points){
  if(!points||points.length<2)return Infinity;
  let best=Infinity;
  for(let i=0;i<points.length;i++){
   best=Math.min(best,segmentDistanceMeters(point,points[i],points[(i+1)%points.length]));
  }
  return best;
 }
 function intersectsRegion(selection,point,radiusMeters=0){
  if(!selection)return false;
  const center=latLng(point),radius=Number(radiusMeters)||0;
  if(!center||!valid(center.lat)||!valid(center.lng))return false;
  if(containsPoint(selection,center))return true;
  if(radius<=0)return false;
  if(selection.kind==='circle')return distanceMeters(center,selection.center)<=Number(selection.radius)+radius;
  const boundary=selection.kind==='ellipse'?ellipsePoints(selection):selection.kind==='polygon'?selection.points:null;
  if(!boundary?.length)return false;
  return distanceToBoundaryMeters(center,boundary)<=radius+1.5;
 }
 function matchListing(selection,listing){
  if(!selection||!listing||!valid(listing.lat)||!valid(listing.lon)||listing.lat===null||listing.lon===null)return null;
  const point={lat:+listing.lat,lng:+listing.lon};
  const verified=listing.map_status==='pin'&&listing.coord_source==='ilan harita işareti';
  const approx=listing.map_status==='approx'||(listing.map_status!=='pin'&&/yaklaş|yaklas|harita merkez|yandex|bölge merkez|bolge merkez/i.test(String(listing.coord_source||'')));
  if(!verified&&!approx)return null;
  const radius=approx&&Number.isFinite(+listing.map_radius_m)&&+listing.map_radius_m>=25?Math.min(+listing.map_radius_m,10000):0;
  if(!intersectsRegion(selection,point,radius))return null;
  const centerInside=containsPoint(selection,point);
  return {
   confidence:verified?'verified':'approximate',
   centerInside,
   overlaps:!centerInside&&radius>0,
   radiusMeters:radius
  };
 }
 root.GuvenaySpatial=Object.freeze({distanceMeters,insidePolygon,ellipsePoints,containsPoint,intersectsRegion,matchListing});
})(typeof window!=='undefined'?window:globalThis);
