import { API_BASE_URL } from './config';

// The server serves its own Leaflet copies (the web map uses the same files), so the map does not depend on a public CDN.

/** The page the Map tab shows inside a WebView: Leaflet draws the self-hosted .pmtiles map, the app sends the pins. */
export type MapPinColors = { pin: string; onPin: string; selected: string; onSelected: string; canvas?: string; dark?: boolean };
export function mapHtml(tilesUrl: string, lang: 'ar' | 'en', c: MapPinColors = { pin: '#0F3F34', onPin: '#fff', selected: '#082921', onSelected: '#fff' }): string {
  // Read when the page is built: the server can be switched (staging) while the app runs.
  const STATIC = `${API_BASE_URL}/app/static`;
  const tiles = JSON.stringify(tilesUrl).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="${STATIC}/leaflet.css">
<style>
html,body,#m{height:100%;margin:0;background:${c.canvas ?? '#E7EEF6'}}
.leaflet-top .leaflet-control{margin-top:70px}${c.dark ? `
.leaflet-bar{border-color:rgba(255,255,255,.18)!important;box-shadow:0 4px 12px rgba(0,0,0,.4)!important}
.leaflet-bar a,.leaflet-bar a:hover{background:#122420!important;color:#E6F2EE!important;border-bottom-color:rgba(255,255,255,.14)!important}` : ''}
.pin{background:${c.pin};color:${c.onPin};border:1px solid rgba(255,255,255,.44);border-radius:999px;font:700 12px sans-serif;display:flex;align-items:center;min-height:34px;gap:5px;padding:0 10px;width:max-content;max-width:164px;direction:${lang === 'ar' ? 'rtl' : 'ltr'};transform:translate(-50%,-50%);box-shadow:0 4px 12px rgba(8,41,33,.28)}
.pin-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pin-count{flex:none}
.pin.sel{background:${c.selected};color:${c.onSelected};border-color:#6EE7B7;box-shadow:0 5px 15px rgba(8,41,33,.44)}
.pin.cluster{border-style:solid;border-width:2px;border-color:rgba(255,255,255,.78);padding:0 11px;min-width:36px;justify-content:center;font-variant-numeric:tabular-nums}
.pin.cluster.sel{border-color:#6EE7B7}
.leaflet-marker-icon:focus-visible .pin{outline:2px solid #34D399;outline-offset:2px}
</style>
</head><body><div id="m"></div>
<script src="${STATIC}/leaflet.js"></script>
<script src="${STATIC}/protomaps-leaflet.js"></script>
<script>
(function(){
  var post=function(o){window.ReactNativeWebView.postMessage(JSON.stringify(o));};
  var map=L.map('m',{zoomControl:true,attributionControl:false,minZoom:5,maxZoom:17}).setView([30.05,31.45],9);
  protomapsL.leafletLayer({url:${tiles},flavor:'${c.dark ? 'dark' : 'light'}',lang:'${lang}'}).addTo(map);
  var layer=L.layerGroup().addTo(map);var fitted=false;var allPins=[];var currentSelId=null;
  var pinName=function(p){return ('${lang}'==='ar'?p.name_ar:p.name_en)||p.name;};
  function renderPins(){
    layer.clearLayers();
    if(!allPins.length)return;
    var zoom=map.getZoom();
    var clusters=[];
    if(zoom<16){
      var R=68;
      allPins.forEach(function(p){
        var pt=map.latLngToContainerPoint([p.lat,p.lng]);
        var hit=null;
        for(var i=0;i<clusters.length;i++){
          var c=clusters[i];
          var dx=pt.x-c.x,dy=pt.y-c.y;
          if(dx*dx+dy*dy<=R*R){hit=c;break;}
        }
        if(hit){
          hit.pins.push(p);
          hit.total+=p.n;
          if(p.id===currentSelId)hit.hasSel=true;
          var k=hit.pins.length;
          hit.x=(hit.x*(k-1)+pt.x)/k;
          hit.y=(hit.y*(k-1)+pt.y)/k;
        }else{
          clusters.push({x:pt.x,y:pt.y,pins:[p],total:p.n,hasSel:p.id===currentSelId});
        }
      });
    }else{
      allPins.forEach(function(p){clusters.push({pins:[p],total:p.n,hasSel:p.id===currentSelId});});
    }
    clusters.forEach(function(c){
      if(c.pins.length===1){
        var p=c.pins[0];
        var name=pinName(p);
        var pin=document.createElement('div');pin.className='pin'+(p.id===currentSelId?' sel':'');
        var label=document.createElement('span');label.className='pin-name';label.textContent=name;
        var count=document.createElement('span');count.className='pin-count';count.textContent='('+p.n+')';
        pin.append(label,count);
        var icon=L.divIcon({className:'',html:pin,iconSize:[0,0],iconAnchor:[0,0]});
        L.marker([p.lat,p.lng],{icon:icon,title:name+' ('+p.n+')',zIndexOffset:p.id===currentSelId?1000:0}).on('click',function(){post({type:'pin',id:p.id,name:name});}).addTo(layer);
      }else{
        var pts=c.pins.map(function(p){return [p.lat,p.lng];});
        var lat=0,lng=0;c.pins.forEach(function(p){lat+=p.lat;lng+=p.lng;});lat/=c.pins.length;lng/=c.pins.length;
        var box=document.createElement('div');box.className='pin cluster'+(c.hasSel?' sel':'');
        var label=document.createElement('span');label.className='pin-count';label.textContent=c.pins.length+' · '+c.total;
        box.append(label);
        var icon=L.divIcon({className:'',html:box,iconSize:[0,0],iconAnchor:[0,0]});
        L.marker([lat,lng],{icon:icon,title:c.pins.length+' places ('+c.total+')',zIndexOffset:c.hasSel?900:500}).on('click',function(){map.fitBounds(pts,{padding:[50,50],maxZoom:16});}).addTo(layer);
      }
    });
  }
  map.on('zoomend moveend',renderPins);
  window.setPins=function(pins,selId){
    allPins=pins||[];currentSelId=selId||null;
    if(allPins.length&&!fitted){fitted=true;map.fitBounds(allPins.map(function(p){return [p.lat,p.lng];}),{padding:[40,40],maxZoom:13});}
    renderPins();
  };
  window.flyTo=function(lat,lng,z){map.flyTo([lat,lng],z||14,{duration:0.8});};
  post({type:'ready'});
})();
</script></body></html>`;
}
