import { initializeApp } from "firebase/app";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut, sendPasswordResetEmail,
  updateProfile as updateAuthProfile
} from "firebase/auth";
import {
  getFirestore, collection, doc, setDoc, getDoc, getDocs, query,
  orderBy, limit, where, serverTimestamp, runTransaction,
  addDoc, onSnapshot
} from "firebase/firestore";
import { firebaseConfig } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
let currentUser = null;
let currentProfile = null;
let authMode = "signin";
let feedUnsub = null;
let toastTimer;

function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2800)}
function safeText(value=""){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function initials(name="User"){return name.trim().slice(0,1).toUpperCase()||"U"}
function dateLabel(ts){if(!ts?.toDate)return "just now";return ts.toDate().toLocaleString()}
function requireUser(){if(!currentUser){openAuth();throw new Error("Please sign in first.")}}
function showView(name){document.querySelectorAll(".view").forEach(v=>v.classList.add("hidden"));$(name+"View").classList.remove("hidden");document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===name));if(name==="profile")renderProfile()}
function openAuth(){ $("authModal").classList.remove("hidden");$("authMessage").textContent=""}
function closeAuth(){ $("authModal").classList.add("hidden")}
function setAuthMode(mode){authMode=mode;const signup=mode==="signup";$("authTitle").textContent=signup?"Create your account":"Sign in";$("authSubmit").textContent=signup?"Create account":"Sign in";$("signupFields").classList.toggle("hidden",!signup);$("resetPassword").classList.toggle("hidden",signup);$("signInTab").classList.toggle("active",!signup);$("signUpTab").classList.toggle("active",signup);$("authMessage").textContent=""}
function setStatus(text){$("connectionState").innerHTML=`<i></i> ${safeText(text)}`}
async function ensureProfile(user,displayName=""){
  const ref=doc(db,"profiles",user.uid), snap=await getDoc(ref);
  if(!snap.exists()){
    const base=(user.email?.split("@")[0]||"member").toLowerCase().replace(/[^a-z0-9_]/g,"").slice(0,18)||"member";
    await setDoc(ref,{uid:user.uid,username:base+"_"+user.uid.slice(0,5),displayName:displayName||user.displayName||base,bio:"",createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  }
  const result=await getDoc(ref);return result.data();
}
function updateIdentity(){
  const name=currentProfile?.displayName||currentUser?.displayName||"Guest visitor";
  const handle=currentProfile?.username||"guest";
  $("sideName").textContent=name;$("sideHandle").textContent="@"+handle;$("sideAvatar").textContent=initials(name);
  $("logoutBtn").classList.toggle("hidden",!currentUser);$("authOpen").classList.toggle("hidden",!!currentUser);
}
function renderProfile(){
  $("profileDisplay").textContent=currentProfile?.displayName||"Not signed in";
  $("profileUsername").textContent="@"+(currentProfile?.username||"guest");
  $("profileAvatar").textContent=initials(currentProfile?.displayName||"User");
  $("displayName").value=currentProfile?.displayName||"";
  $("username").value=currentProfile?.username||"";
  $("bio").value=currentProfile?.bio||"";
  $("saveProfile").disabled=!currentUser;
}
async function loadFeed(){
  if(feedUnsub)feedUnsub();
  $("feedStatus").textContent="Loading public posts…";
  const q=query(collection(db,"posts"),where("visibility","==","public"),orderBy("createdAt","desc"),limit(40));
  feedUnsub=onSnapshot(q,snap=>{
    $("feedList").innerHTML="";
    if(snap.empty){$("feedStatus").textContent="No public posts yet. Be the first to share an idea.";return}
    $("feedStatus").textContent=`Showing ${snap.size} recent public posts.`;
    snap.forEach(d=>renderPost(d.id,d.data()));
  },err=>{$("feedStatus").textContent="Could not load posts. Check Firestore setup and indexes.";console.error(err)});
}
function renderPost(id,p){
  const authorName=safeText(p.authorName||"Community member"), username=safeText(p.username||"member");
  const liked=!!currentUser&&(p.likedBy||[]).includes(currentUser.uid);
  const card=document.createElement("article");card.className="panel post-card";card.dataset.post=id;
  card.innerHTML=`<div class="post-head"><div class="avatar">${safeText(initials(p.authorName))}</div><div class="post-author">${authorName}<small>@${username}</small></div><div class="post-time">${safeText(dateLabel(p.createdAt))}</div></div><div class="post-body">${safeText(p.body||"")}</div><div class="post-actions"><button class="action-btn like-btn ${liked?"liked":""}">${liked?"♥":"♡"} ${Number(p.likeCount||0)} Like</button><button class="action-btn comments-toggle">▤ Comments</button></div><div class="comments hidden"><div class="comment-list"></div><div class="comment-area"><input maxlength="1000" placeholder="Write a comment…"><button class="btn btn-outline comment-send">Send</button></div></div>`;
  card.querySelector(".like-btn").addEventListener("click",()=>toggleLike(id,p));
  card.querySelector(".comments-toggle").addEventListener("click",()=>{const area=card.querySelector(".comments");area.classList.toggle("hidden");if(!area.classList.contains("hidden"))loadComments(id,card)});
  card.querySelector(".comment-send").addEventListener("click",()=>sendComment(id,card));
  $("feedList").append(card);
}
async function toggleLike(postId,post){
  try{requireUser();const ref=doc(db,"posts",postId);await runTransaction(db,async tx=>{const snap=await tx.get(ref);if(!snap.exists())return;const data=snap.data(),arr=data.likedBy||[],has=arr.includes(currentUser.uid);tx.update(ref,{likedBy:has?arr.filter(x=>x!==currentUser.uid):[...arr,currentUser.uid],likeCount:Math.max(0,Number(data.likeCount||0)+(has?-1:1))})})}catch(e){toast(e.message)}
}
async function loadComments(postId,card){
  const list=card.querySelector(".comment-list");list.innerHTML="Loading…";
  try{const q=query(collection(db,"posts",postId,"comments"),orderBy("createdAt","asc"),limit(30));const snap=await getDocs(q);list.innerHTML="";if(snap.empty){list.textContent="No comments yet.";return}snap.forEach(d=>{const c=d.data(),el=document.createElement("div");el.className="comment";el.innerHTML=`<b>${safeText(c.authorName||"Member")}</b>${safeText(c.body||"")}`;list.append(el)})}catch(e){list.textContent="Comments unavailable."}
}
async function sendComment(postId,card){
  try{requireUser();const input=card.querySelector(".comment-area input"),body=input.value.trim();if(!body)return;await addDoc(collection(db,"posts",postId,"comments"),{uid:currentUser.uid,authorName:currentProfile.displayName,body,createdAt:serverTimestamp()});input.value="";loadComments(postId,card)}catch(e){toast(e.message)}
}
async function searchPeople(){
  const term=$("peopleSearch").value.trim().toLowerCase();if(term.length<2){$("peopleStatus").textContent="Enter at least 2 characters.";return}
  $("peopleStatus").textContent="Searching public profiles…";$("peopleList").innerHTML="";
  try{
    const q=query(collection(db,"profiles"),orderBy("username"),limit(100));const snap=await getDocs(q);
    const matches=snap.docs.map(d=>d.data()).filter(p=>(p.username||"").toLowerCase().includes(term)||(p.displayName||"").toLowerCase().includes(term)).slice(0,30);
    $("peopleStatus").textContent=matches.length?`${matches.length} matching public profiles.`:"No matching profiles found.";
    matches.forEach(p=>{
      const el=document.createElement("div");el.className="panel person-card";
      el.innerHTML=`<div class="avatar">${safeText(initials(p.displayName))}</div><div class="person-info"><b>${safeText(p.displayName||"Member")}</b><small>@${safeText(p.username||"")}</small></div><button class="btn btn-outline follow-btn">${currentUser&&p.uid===currentUser.uid?"You":"Follow"}</button>`;
      const btn=el.querySelector("button");if(!currentUser||p.uid===currentUser.uid)btn.disabled=true;else btn.addEventListener("click",()=>followUser(p.uid,btn));
      $("peopleList").append(el);
    });
  }catch(e){console.error(e);$("peopleStatus").textContent="Search failed. Confirm Firestore indexes and rules."}
}
async function followUser(targetUid,button){
  try{requireUser();await setDoc(doc(db,"follows",currentUser.uid+"_"+targetUid),{followerUid:currentUser.uid,followingUid:targetUid,createdAt:serverTimestamp()});button.textContent="Following";button.disabled=true;toast("Follow saved.")}catch(e){toast(e.message)}
}
async function publishPost(){
  try{requireUser();const body=$("postText").value.trim();if(!body){toast("Write something first.");return}const btn=$("publishPost");btn.disabled=true;
    await addDoc(collection(db,"posts"),{uid:currentUser.uid,authorName:currentProfile.displayName,username:currentProfile.username,body,visibility:"public",likeCount:0,likedBy:[],createdAt:serverTimestamp()});
    $("postText").value="";$("postCount").textContent="0 / 10,000";toast("Your post is published.");showView("feed");
  }catch(e){toast(e.message)}finally{$("publishPost").disabled=false}
}
async function saveProfile(){
  try{requireUser();const displayName=$("displayName").value.trim(),username=$("username").value.trim().toLowerCase(),bio=$("bio").value.trim();
    if(displayName.length<2)throw new Error("Display name must have at least 2 characters.");
    if(!/^[a-z0-9_]{3,24}$/.test(username))throw new Error("Username must be 3–24 characters: lowercase letters, numbers, underscores.");
    const existing=await getDocs(query(collection(db,"profiles"),where("username","==",username),limit(2)));
    if(existing.docs.some(d=>d.id!==currentUser.uid))throw new Error("That username is already taken.");
    await setDoc(doc(db,"profiles",currentUser.uid),{uid:currentUser.uid,displayName,username,bio,updatedAt:serverTimestamp()},{merge:true});
    currentProfile=await ensureProfile(currentUser);updateIdentity();renderProfile();toast("Profile updated.");
  }catch(e){toast(e.message)}
}
$("authOpen").addEventListener("click",openAuth);$("authClose").addEventListener("click",closeAuth);
$("signInTab").addEventListener("click",()=>setAuthMode("signin"));$("signUpTab").addEventListener("click",()=>setAuthMode("signup"));
$("authSubmit").addEventListener("click",async()=>{
  const email=$("authEmail").value.trim(),password=$("authPassword").value;
  try{
    $("authSubmit").disabled=true;$("authMessage").textContent="";
    if(authMode==="signup"){
      if(password.length<8)throw new Error("Use a password with at least 8 characters.");
      const name=$("signupName").value.trim();if(name.length<2)throw new Error("Enter a display name.");
      const cred=await createUserWithEmailAndPassword(auth,email,password);await updateAuthProfile(cred.user,{displayName:name});currentProfile=await ensureProfile(cred.user,name);
    }else{await signInWithEmailAndPassword(auth,email,password)}
    closeAuth();toast("Account ready.");
  }catch(e){$("authMessage").textContent=e.message}finally{$("authSubmit").disabled=false}
});
$("resetPassword").addEventListener("click",async()=>{try{const email=$("authEmail").value.trim();if(!email)throw new Error("Enter your email first.");await sendPasswordResetEmail(auth,email);$("authMessage").textContent="Password reset email sent if the account exists."}catch(e){$("authMessage").textContent=e.message}});
$("logoutBtn").addEventListener("click",()=>signOut(auth).then(()=>toast("Signed out.")));
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.view)));
$("refreshFeed").addEventListener("click",loadFeed);$("searchPeople").addEventListener("click",searchPeople);$("peopleSearch").addEventListener("keydown",e=>{if(e.key==="Enter")searchPeople()});
$("publishPost").addEventListener("click",publishPost);$("saveProfile").addEventListener("click",saveProfile);
$("postText").addEventListener("input",e=>$("postCount").textContent=`${e.target.value.length} / 10,000`);
onAuthStateChanged(auth,async user=>{
  currentUser=user;
  try{if(user){currentProfile=await ensureProfile(user);setStatus("Connected");}else{currentProfile=null;setStatus("Guest mode")}}
  catch(e){console.error(e);setStatus("Setup required")}
  updateIdentity();renderProfile();loadFeed();
});
setAuthMode("signin");
