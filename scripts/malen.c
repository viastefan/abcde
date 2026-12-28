// Gemalte Hintergründe für Stundello: Farbfeld wird entlang eines Strömungsfelds verwischt (wie bewegte Pinselhaare).
// gcc -O3 -march=native -ffast-math -fopenmp mal.c -o mal -lm ; ./mal seed B H stil > bild.ppm
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
static unsigned P[512];
static float hsh(int x,int y,int s){unsigned h=(unsigned)x*374761393u+(unsigned)y*668265263u+(unsigned)s*2147483647u;h=(h^(h>>13))*1274126177u;h^=h>>16;return (h&0xffffff)/16777215.f;}
static float vn(float x,float y,int s){int xi=(int)floorf(x),yi=(int)floorf(y);float fx=x-xi,fy=y-yi;fx=fx*fx*fx*(fx*(fx*6-15)+10);fy=fy*fy*fy*(fy*(fy*6-15)+10);float a=hsh(xi,yi,s),b=hsh(xi+1,yi,s),c=hsh(xi,yi+1,s),d=hsh(xi+1,yi+1,s);return a+(b-a)*fx+(c-a)*fy+(a-b-c+d)*fx*fy;}
static float fbm(float x,float y,int s,int o){float v=0,a=.5f,n=0;for(int i=0;i<o;i++){v+=a*vn(x,y,s+i*17);n+=a;a*=.5f;float t=x*1.6f-y*1.2f;y=x*1.2f+y*1.6f+7.3f;x=t+3.1f;}return v/n;}
static float kl(float x){return x<0?0:x>1?1:x;}
static float ss(float a,float b,float x){x=kl((x-a)/(b-a));return x*x*(3-2*x);}
static float psi(float X,float Y,int S,float w,float d){float qx=fbm(X*.7f,Y*.7f,S+3,2)-.5f,qy=fbm(X*.7f+5.2f,Y*.7f+1.3f,S+5,2)-.5f;return w*fbm(X*.8f+qx*.8f,Y*.8f+qy*.8f,S+11,2)+(X*sinf(d)-Y*cosf(d));}
typedef struct{float p;float r,g,b;}St;
static float lin(int c){float v=c/255.f;return v<=.04045f?v/12.92f:powf((v+.055f)/1.055f,2.4f);}
static float srgb(float v){v=kl(v);return v<=.0031308f?v*12.92f:1.055f*powf(v,1/2.4f)-.055f;}
static int nst;static St st[12];
static void pal(const char*s){nst=0;char*b=strdup(s);for(char*t=strtok(b," ");t;t=strtok(0," ")){float p;unsigned h;sscanf(t,"%f:%x",&p,&h);st[nst++]=(St){p,lin(h>>16),lin(h>>8&255),lin(h&255)};}}
static float LUT[1025][3];
static void lut(){for(int i=0;i<=1024;i++){float v=i/1024.f;int k=0;while(k<nst-2&&v>st[k+1].p)k++;float t=kl((v-st[k].p)/(st[k+1].p-st[k].p));LUT[i][0]=st[k].r+(st[k+1].r-st[k].r)*t;LUT[i][1]=st[k].g+(st[k+1].g-st[k].g)*t;LUT[i][2]=st[k].b+(st[k+1].b-st[k].b)*t;}}
int main(int c,char**v){int S=atoi(v[1]),W=atoi(v[2]),H=atoi(v[3]);pal(v[4]);lut();float dreh=c>5?atof(v[5]):.6f,wirbel=c>6?atof(v[6]):1.6f,haar=c>7?atof(v[7]):.2f,lang=c>8?atof(v[8]):150,mass=c>9?atof(v[9]):1.f,mitte=c>10?atof(v[10]):0;
 long N=(long)W*H;float sc=1600.f/W; // alle Maße in 1600er-Einheiten
 float*fx=malloc(4*N),*fy=malloc(4*N),*F=malloc(4*N);float*out=malloc(12*N);
 #pragma omp parallel for schedule(dynamic,8)
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){float X=x*sc/1000*mass,Y=y*sc/1000*mass;long i=(long)y*W+x;
  float qx=fbm(X*1.3f,Y*1.3f,S+3,3)-.5f,qy=fbm(X*1.3f+5.2f,Y*1.3f+1.3f,S+5,3)-.5f;
  float e=.004f,p0=psi(X,Y,S,wirbel,dreh),px=psi(X+e,Y,S,wirbel,dreh)-p0,py=psi(X,Y+e,S,wirbel,dreh)-p0; // quellenfrei, mit klarer Hauptrichtung
  float gx=py,gy=-px,gl=sqrtf(gx*gx+gy*gy)+1e-6f;fx[i]=gx/gl;fy[i]=gy/gl;
  // Farbfeld: große weiche Formen, entlang der Strömung gedehnt
  float pp=p0,la=X*cosf(dreh)+Y*sinf(dreh);float w1=fbm(pp*2.1f+qx*1.2f,la*.75f+qy*1.2f,S+23,3),w2=fbm(pp*5.2f+qy*1.4f,la*1.5f-qx*1.4f,S+31,3);
  float f=w1*.74f+w2*.26f;f=(f-.5f)*2.35f+.5f+mitte;F[i]=f;}
 // Farbwert je Punkt einmal ausrechnen, dann entlang der Strömung in Ein-Punkt-Schritten verwischen
 float*V=malloc(4*N),*U=malloc(4*N);
 #pragma omp parallel for schedule(dynamic,8)
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){long i=(long)y*W+x;float u=x*sc,w=y*sc,X=u/1000*mass,Y=w/1000*mass;
  float un=ss(.36f,.62f,fbm(X*1.9f+9,Y*1.9f+2,S+47,3));U[i]=un; // unscharfe Zonen wie in einem bewegten Foto
  V[i]=F[i]+haar*((vn(u*.62f,w*.62f,S+61)-.5f)*.85f*(1-un*.96f)+(vn(u*.16f,w*.16f,S+67)-.5f)*1.9f*(1-un*.8f)+(vn(u*.05f,w*.05f,S+71)-.5f)*2.2f*(1-un*.35f));}
 #pragma omp parallel for schedule(dynamic,4)
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){long i=(long)y*W+x;float X=x*sc/1000*mass,Y=y*sc/1000*mass;
  float L=lang/sc*(.35f+1.1f*fbm(X*2.2f+4,Y*2.2f+8,S+53,2)+.5f*U[i]);int n=(int)L;float R=0,G=0,B=0,A=0;
  for(int d=-1;d<=1;d+=2){float px=x+.5f,py=y+.5f;long j=i;for(int k=0;k<n;k++){if(k||d>0){float g=k/(float)n;g=1-g*g;g*=g;int q=(int)(kl(V[j])*1024);R+=LUT[q][0]*g;G+=LUT[q][1]*g;B+=LUT[q][2]*g;A+=g;}
    px+=fx[j]*d;py+=fy[j]*d;int ix=(int)px,iy=(int)py;if(px<0||py<0||ix>=W||iy>=H)break;j=(long)iy*W+ix;}}
  out[i*3]=R/A;out[i*3+1]=G/A;out[i*3+2]=B/A;}
 // etwas Relief aus der Helligkeit (Farbauftrag) und feines Korn
 unsigned char*o=malloc(3*N);
 #pragma omp parallel for
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){long i=(long)y*W+x;int a=x>1?-2:0,b=y>1?-2:0;float l=out[i*3]*.3f+out[i*3+1]*.6f+out[i*3+2]*.1f;long j=i+a+(long)b*W;float m=out[j*3]*.3f+out[j*3+1]*.6f+out[j*3+2]*.1f;float r=(l-m)*1.1f;if(r>.05f)r=.05f;if(r<-.05f)r=-.05f;
  float k=(hsh(x,y,S+91)+hsh(x,y,S+92)-1)*.011f;for(int q=0;q<3;q++){float z=srgb(out[i*3+q])*(1+r)+k;o[i*3+q]=(unsigned char)(kl(z)*255+.5f);}}
 printf("P6\n%d %d\n255\n",W,H);fwrite(o,3,N,stdout);return 0;}
