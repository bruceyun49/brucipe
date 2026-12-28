/* Two Bowls — shared recipe book on Supabase */
{
/* ================= data layer ================= */
const CFG = window.BRUCIPE_CONFIG || {};
const configured = CFG.url && CFG.anonKey && !/YOUR-/.test(CFG.url + CFG.anonKey);

function makeApi() {
  const sb = window.supabase.createClient(CFG.url, CFG.anonKey);
  const must = ({ data, error }) => { if (error) throw error; return data; };
  const uid = async () => (await sb.auth.getSession()).data.session?.user?.id || null;
  return {
    async session() { return (await sb.auth.getSession()).data.session?.user || null; },
    onAuth(cb) { sb.auth.onAuthStateChange((ev, s) => cb(ev, s?.user || null)); },
    async signUp(email, password, name) {
      const r = must(await sb.auth.signUp({ email, password, options: { data: { display_name: name }, emailRedirectTo: location.origin + location.pathname } }));
      return { needsConfirm: !r.session };
    },
    async signIn(email, password) { must(await sb.auth.signInWithPassword({ email, password })); },
    async signInGoogle() { must(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } })); },
    async signOut() { await sb.auth.signOut(); },
    async resetPassword(email) { must(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },
    async updatePassword(password) { must(await sb.auth.updateUser({ password })); },
    async profiles() {
      const r = await sb.from('profiles').select('id,display_name,bio,is_admin,avatar');
      if (!r.error) return r.data;
      return must(await sb.from('profiles').select('id,display_name,bio,is_admin')); // database not updated yet
    },
    async removePhotos(paths) { const me = await uid(); const own = (paths || []).filter(p => p && p.startsWith(me + '/')); if (own.length) await sb.storage.from('photos').remove(own); },
    async updateProfile(p) { const id = await uid(); must(await sb.from('profiles').update(p).eq('id', id)); },
    async recipes() { return must(await sb.from('recipes').select('*').order('created_at', { ascending: false }).limit(1000)); },
    async saveRecipe(rec, id) {
      if (id) return must(await sb.from('recipes').update(rec).eq('id', id).select('id').single()).id;
      return must(await sb.from('recipes').insert(rec).select('id').single()).id;
    },
    async deleteRecipe(id, photos) {
      must(await sb.from('recipes').delete().eq('id', id));
      const me = await uid(); const own = (photos || []).filter(p => p.startsWith(me + '/'));
      if (own.length) await sb.storage.from('photos').remove(own);
    },
    async uploadPhoto(blob) {
      const me = await uid(); const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `${me}/${crypto.randomUUID()}.${ext}`;
      must(await sb.storage.from('photos').upload(path, blob, { contentType: blob.type || 'image/jpeg' }));
      return path;
    },
    photoUrl(path) { return sb.storage.from('photos').getPublicUrl(path).data.publicUrl; },
    async favorites() { return must(await sb.from('favorites').select('recipe_id')).map(x => x.recipe_id); },
    async setFavorite(id, on) {
      if (on) must(await sb.from('favorites').upsert({ user_id: await uid(), recipe_id: id }));
      else must(await sb.from('favorites').delete().eq('recipe_id', id));
    },
    async grocery() { const r = must(await sb.from('grocery_lists').select('data').maybeSingle()); return r ? r.data : null; },
    async saveGrocery(data) { must(await sb.from('grocery_lists').upsert({ user_id: await uid(), data, updated_at: new Date().toISOString() })); },
    async trips() { return must(await sb.from('trips').select('*').order('date', { ascending: false }).limit(1000)); },
    async addTrip(t) { must(await sb.from('trips').insert(t)); },
    async deleteTrip(id) { must(await sb.from('trips').delete().eq('id', id)); },
    async spotlight() { const r = must(await sb.from('settings').select('value').eq('key', 'spotlight').maybeSingle()); return r ? r.value : {}; },
    async setSpotlight(value) { must(await sb.from('settings').upsert({ key: 'spotlight', value })); },
    async importUrl(url) {
      const { data, error } = await sb.functions.invoke('import-recipe', { body: { url } });
      if (error) { let code = 'failed'; try { code = (await error.context.json()).error || code; } catch (e) {} throw { code }; }
      return data;
    },
  };
}
const API = window.BRUCIPE_API || (configured && window.supabase ? makeApi() : null);

/* ================= language ================= */
const T = {
en: { privacy:'Privacy', terms:'Terms', home:'Home', recipes:'My Cookbook', explore:'Explore', cats:'Categories', grocery:'Grocery', add:'+ Add', langBtn:'한국어', login:'Log in',
heroTitle:'What are we cooking today?', heroSub:n=>`${n} recipe${n>1?'s':''} from ${''}cooks like you. Search by name or by what's in the fridge.`, heroEmpty:'A shared recipe book. Add your first recipe — type it in, or paste a link and let it fill itself out.',
searchPh:'Search recipes or ingredients…', addNew:'+ Add new recipe', makeList:'Make grocery list',
spotlight:'Recipe for Today', spotTag:'Today', spotPinned:'Featured', share:'Share link', copied:'Link copied', shareFail:'Copy this link:', byCook:n=>`by ${n}`, cookRecipes:n=>`${n} recipe${n>1?'s':''}`, seeCook:n=>`See all of ${n}'s recipes →`, moreFrom:n=>`More from ${n}`,
cooks:'Cooks', recent:'Recently added', seeAll:'See all', noRecipes:'No recipes yet', noRecipesHint:'Go to My Cookbook and tap “+ Add” to start the collection.', sortL2:'Sort by', typeL2:'Type', catL3:'Category', allTypes:'All types', allCats:'All categories', bookEmpty:'Your cookbook is empty', bookEmptyHint:'Add your own recipe, or save ones you like from Explore.', exploreEmpty:'No recipes from other cooks yet', exploreSub:'Recipes from other cooks', bookSub:'Your recipes and the ones you saved', fromMine:'From my cookbook', fromOthers:'From other cooks', searchTitle:q=>`Results for “${q}”`, noMatch:'No matches', more:'More options', backBook:'← My Cookbook', backExplore:'← Explore', myBook:'My Cookbook',
all:'All', scopeAll:'Everyone', scopeMine:'My recipes', viewL:'View', viewGrid:'App view', viewList:'List view', nameRecipes:n=>`${n}'s Recipes`, scopeSaved:'Saved', searchNameIng:'Search name or ingredient…', sNew:'Newest', sAz:'A–Z', sEasy:'Easiest', sHard:'Hardest', sortL:'Sort',
nothing:'Nothing matches', nothingHint:'Try another word or category.', addFirst:'Add your first one',
notFound:'Recipe not found', back:'Back to recipes', loading:'Loading…', allRecipes:'← All recipes',
level:'Level', time:'Time', serves:'Serves', min:'min', onList:'✓ On grocery list', addList:'+ Add to grocery list', edit:'Edit', del:'Delete',
delQ:x=>`Delete “${x}” for good?`, keep:'Keep', from:'From', ingredients:'Ingredients', how:'How to make it', noIng:'No ingredients listed.', noSteps:'No steps yet.', scale:'Scale', prevPh:'Previous photo', nextPh:'Next photo',
save:'♡ Save', saved:'♥ Saved', private:'Only you can see this recipe', pin:'Make Recipe for Today', unpin:'Remove from Recipe for Today', pinned:'Recipe for Today',
lv:['','Easy','Medium','Hard'],
editRecipe:'Edit recipe', newRecipe:'Add a new recipe', fillTitle:'Fill it out from a website', urlPh:'Paste a recipe link, e.g. https://…', fillIn:'Fill in',
fillHint:'Works with most recipe sites. Check everything before saving. If a site doesn’t work, paste the recipe text instead.',
pasteOr:'Or paste recipe text', pastePh:'Paste the whole recipe here — title, ingredients, then steps…', fillText:'Fill in from text',
title:'Title', titlePh:'Kimchi fried rice', typeL:'Type', catL2:'Category', catPh:'Choose or type', totalTime:'Total time (min)', servings:'Servings', cookLevel:'Cook level',
visL:'Who can see it', visPublic:'Everyone', visPrivate:'Only me',
photos:'Photos', addPhoto:'+ Add<br>photo', photoHint:'Photos are resized to save space.', uploading:n=>`Uploading ${n}…`, removePhoto:'Remove photo', uploadFail:'Upload failed.',
ingLabel:'Ingredients — one per line', ingPh:'2 cups cooked rice\n1 cup kimchi, chopped\n1 tbsp gochujang\n2 to 3 cloves garlic\n1 box tofu',
ingHint:'Write the amount and unit with each ingredient — “1 1/2 cups flour”, “2 to 3 cloves garlic”, “간장 2큰술” — so the grocery list can add them up.',
stepsLabel:'Recipe steps — one per line', stepsPh:'Heat oil in a pan over medium heat.\nAdd kimchi and cook 3 minutes.', notes:'Notes', notesPh:'Tips, substitutions, where it came from…',
saveChanges:'Save changes', saveRecipe:'Save recipe', cancel:'Cancel', errTitle:'Give your recipe a title.', errSave:m=>'Could not save — '+(m||'try again.'),
needUrl:'Paste a full link starting with https://', needText:'Paste the recipe text first.', looking:'Reading the recipe page…', reading:'Reading the recipe…',
filled:'Filled in — check everything below, then save.', imp:{no_recipe:"That page doesn't include recipe data Two Bowls can read. Paste the recipe text instead.", fetch_failed:"Couldn't open that page. Check the link, or paste the recipe text instead.", bad_url:'That link doesn’t look right.', login:'Please log in again.', failed:"That didn't work. Try again, or paste the recipe text instead."},
textFail:"Couldn't find ingredients in that text. Make sure it has an “Ingredients” section.",
groTitle2:'Grocery', groSub:"Pick the dishes you're making — their ingredients are added up into one list.", making:'What are you making?', dishSearch:'Search dishes, or type an item to add…',
noDish:x=>`No dish called “${x}”.`, addAsItem:x=>`+ Add “${x}” to the list`, addFirstRecipes:'Add some recipes first.', addRecipe:'+ Add recipe', recommended:'Recommended — tap to add to your list', onYourList:'On your list',
toBuy:'Grocery List', left:n=>`${n} left`, uncheck:'Uncheck all', startOver:'Start over', clearQ:'Clear the whole list?', clear:'Clear',
emptyList:'Nothing yet — pick a dish, or add an item above.', addItemPh:'Add an item (milk, paper towels…)', addBtn:'Add', addedByYou:'Added by you', fewer:'Fewer batches', more:'More batches', remove:'Remove',
sugBought:'Bought before', sugRecipes:'From recipes', sugCommon:'Common items', sugAdd:x=>`+ Add “${x}”`, sugTimes:n=>`${n}×`,
saveHist:'Save to history', saveTitle:'Save what you bought', dateBought:'Date bought', onlyChecked:n=>`Only checked items (${n})`, everything:n=>`Everything on the list (${n})`, clearAfter:'Clear the list after saving', saveN:n=>`Save ${n} item${n>1?'s':''}`, savedN:n=>`Saved ${n} item${n>1?'s':''} to history.`, seeHist:'See history',
histLink:'Purchase history', backGro:'← Grocery list', histTitle:'Purchase history', histSub:'Everything you saved after shopping. Only you can see this.', byDate:'By date', byIng:'By ingredient', histSearch:'Search groceries…', noTrips:'No saved shopping trips yet.', noTripsHint:'After shopping, tap “Save to history” on your grocery list.', goGrocery:'Go to grocery list',
nItems:n=>`${n} item${n>1?'s':''}`, timesBought:n=>n>1?`Bought ${n} times`:'Bought once', lastBought:d=>`last ${d}`, total:'Total', sFreq:'Most bought', sRecent:'Most recent', delTripQ:'Delete this shopping trip?', noMatch:'Nothing matches.',
catTitle:'Categories', catSub:'Pick a type or a category to see its recipes.', noType:'No type yet', noneYet:'No recipes yet',
errLoad:'Could not load recipes. Check your connection and refresh.', errGro:'Could not save the grocery list.', errDel:'Could not delete.',
loginTitle:'Welcome to Two Bowls', signupTitle:'Create your account', email:'Email', password:'Password', pwHint:'At least 6 characters', name:'Your name', namePh:'Shown on your recipes',
doLogin:'Log in', doSignup:'Sign up', google:'Continue with Google', orEmail:'or use email', toSignup:'New here? Create an account', toLogin:'Already have an account? Log in', forgot:'Forgot password?', sendReset:'Email me a reset link',
resetSent:'Check your email for a link to reset your password.', confirmSent:'Almost done — check your email and tap the link to confirm your account, then log in.',
authErr:m=>m||'Something went wrong. Try again.', newPw:'Choose a new password', setPw:'Save new password', pwSaved:'Password updated.',
gateTitle:'Log in to use this', gateGro:'Log in to make grocery lists and keep your shopping history.', gateAdd:'Log in to add your own recipes.', gateSave:'Log in to save recipes you like.',
account:'Your account', menu:'Menu', closeMenu:'Close menu', editProfile:'Edit profile', language:'Language', refLinks:'Reference links', refPh:'https://…', addLink:'+ Add link', removeLink:'Remove link', refHint:'Websites or videos this recipe comes from, or that help with it.', linksSchema:'Saved — but reference links need a database update: run supabase/schema.sql again in Supabase.', noBio:'No bio yet.', profilePhoto:'Profile photo', needSchema:'Profile photos need a database update: run supabase/schema.sql again in the Supabase SQL Editor.', changePhoto:'Change photo', addProfilePhoto:'Add photo', removePhoto2:'Remove', photoUploading:'Uploading…', photoHintP:'A square photo works best. It’s shown on your recipes and cook page.', yourName:'Display name', bio:'About you', bioPh:'Home cook in Houston. Loves Korean food.', saveProfile:'Save', profileSaved:'Saved.', logout:'Log out', viewMyPage:'View my cook page',
cookPage:'Cook', noCookRecipes:'No public recipes yet.', notConfigured:'Two Bowls isn’t connected to its database yet. Fill in config.js — see the README.' },
ko: { privacy:'개인정보 처리방침', terms:'이용약관', home:'홈', recipes:'내 요리책', explore:'둘러보기', cats:'카테고리', grocery:'장보기', add:'+ 추가', langBtn:'English', login:'로그인',
heroTitle:'오늘은 뭘 만들까요?', heroSub:n=>`레시피 ${n}개가 모여 있어요. 요리 이름이나 냉장고 속 재료로 찾아보세요.`, heroEmpty:'함께 만드는 레시피북이에요. 첫 레시피를 직접 쓰거나, 링크를 붙여넣어 자동으로 채워보세요.',
searchPh:'레시피나 재료 검색…', addNew:'+ 새 레시피 추가', makeList:'장보기 목록 만들기',
spotlight:'오늘의 레시피', spotTag:'오늘', spotPinned:'추천', share:'링크 공유', copied:'링크를 복사했어요', shareFail:'이 링크를 복사하세요:', byCook:n=>`${n}님의 레시피`, cookRecipes:n=>`레시피 ${n}개`, seeCook:n=>`${n}님의 레시피 모두 보기 →`, moreFrom:n=>`${n}님의 다른 레시피`,
cooks:'요리하는 사람들', recent:'최근 추가', seeAll:'전체 보기', noRecipes:'아직 레시피가 없어요', noRecipesHint:'내 요리책에서 “+ 추가”를 눌러 시작해보세요.', sortL2:'정렬', typeL2:'종류', catL3:'카테고리', allTypes:'모든 종류', allCats:'모든 카테고리', bookEmpty:'요리책이 비어 있어요', bookEmptyHint:'내 레시피를 추가하거나 둘러보기에서 마음에 드는 레시피를 저장하세요.', exploreEmpty:'아직 다른 사람의 레시피가 없어요', exploreSub:'다른 사람들의 레시피', bookSub:'내 레시피와 저장한 레시피', fromMine:'내 요리책에서', fromOthers:'다른 사람들의 레시피', searchTitle:q=>`“${q}” 검색 결과`, noMatch:'결과 없음', more:'더보기', backBook:'← 내 요리책', backExplore:'← 둘러보기', myBook:'내 요리책',
all:'전체', scopeAll:'모두', scopeMine:'내 레시피', viewL:'보기 방식', viewGrid:'카드형', viewList:'목록형', nameRecipes:n=>`${n}님의 레시피`, scopeSaved:'저장함', searchNameIng:'요리 이름이나 재료 검색…', sNew:'최신순', sAz:'이름순', sEasy:'쉬운 순', sHard:'어려운 순', sortL:'정렬',
nothing:'찾는 레시피가 없어요', nothingHint:'다른 단어나 카테고리로 찾아보세요.', addFirst:'첫 레시피 추가하기',
notFound:'레시피를 찾을 수 없어요', back:'레시피 목록으로', loading:'불러오는 중…', allRecipes:'← 전체 레시피',
level:'난이도', time:'시간', serves:'인분', min:'분', onList:'✓ 장보기 목록에 있음', addList:'+ 장보기 목록에 추가', edit:'수정', del:'삭제',
delQ:x=>`“${x}” 레시피를 삭제할까요?`, keep:'취소', from:'출처', ingredients:'재료', how:'만드는 법', noIng:'재료가 없어요.', noSteps:'조리 순서가 없어요.', scale:'배율', prevPh:'이전 사진', nextPh:'다음 사진',
save:'♡ 저장', saved:'♥ 저장됨', private:'나만 볼 수 있는 레시피예요', pin:'오늘의 레시피로 지정', unpin:'오늘의 레시피에서 내리기', pinned:'오늘의 레시피',
lv:['','쉬움','보통','어려움'],
editRecipe:'레시피 수정', newRecipe:'새 레시피 추가', fillTitle:'웹사이트에서 자동으로 채우기', urlPh:'레시피 링크 붙여넣기 (https://…)', fillIn:'채우기',
fillHint:'대부분의 레시피 사이트에서 작동해요. 저장 전에 꼭 확인하세요. 안 되는 사이트는 레시피 글을 붙여넣어 주세요.',
pasteOr:'또는 레시피 글 붙여넣기', pastePh:'제목, 재료, 조리 순서 순으로 레시피 전체를 붙여넣으세요…', fillText:'글에서 채우기',
title:'제목', titlePh:'김치볶음밥', typeL:'종류', catL2:'카테고리', catPh:'선택하거나 입력', totalTime:'총 조리 시간 (분)', servings:'인분', cookLevel:'난이도',
visL:'공개 범위', visPublic:'모두에게 공개', visPrivate:'나만 보기',
photos:'사진', addPhoto:'+ 사진<br>추가', photoHint:'사진은 용량을 줄여서 저장돼요.', uploading:n=>`${n} 업로드 중…`, removePhoto:'사진 삭제', uploadFail:'업로드에 실패했어요.',
ingLabel:'재료 — 한 줄에 하나씩', ingPh:'밥 2공기\n김치 1컵\n고추장 1큰술\n마늘 2~3쪽\n두부 1모',
ingHint:'재료마다 양과 단위를 함께 써주세요 — “간장 2큰술”, “마늘 2~3쪽”, “2 box tofu”. 그래야 장보기 목록에서 합쳐져요.',
stepsLabel:'조리 순서 — 한 줄에 하나씩', stepsPh:'팬에 기름을 두르고 중불로 달궈요.\n김치를 넣고 3분간 볶아요.', notes:'메모', notesPh:'팁, 대체 재료, 출처 등…',
saveChanges:'변경 저장', saveRecipe:'레시피 저장', cancel:'취소', errTitle:'제목을 입력해주세요.', errSave:m=>'저장하지 못했어요 — '+(m||'다시 시도해주세요.'),
needUrl:'https:// 로 시작하는 전체 링크를 붙여넣어 주세요.', needText:'먼저 레시피 글을 붙여넣어 주세요.', looking:'레시피 페이지를 읽는 중…', reading:'레시피를 읽는 중…',
filled:'다 채웠어요. 아래 내용을 확인한 뒤 저장하세요.', imp:{no_recipe:'이 페이지에서는 레시피 정보를 읽을 수 없어요. 레시피 글을 붙여넣어 주세요.', fetch_failed:'페이지를 열 수 없어요. 링크를 확인하거나 레시피 글을 붙여넣어 주세요.', bad_url:'링크가 올바르지 않아요.', login:'다시 로그인해주세요.', failed:'잘 안 됐어요. 다시 시도하거나 레시피 글을 붙여넣어 주세요.'},
textFail:'글에서 재료를 찾지 못했어요. “재료” 부분이 있는지 확인해주세요.',
groTitle2:'장보기', groSub:'만들 요리를 고르면 재료가 하나의 목록으로 합쳐져요.', making:'뭘 만들 건가요?', dishSearch:'요리 검색 또는 살 것 입력…',
noDish:x=>`“${x}” 요리가 없어요.`, addAsItem:x=>`+ “${x}” 목록에 추가`, addFirstRecipes:'먼저 레시피를 추가해주세요.', addRecipe:'+ 레시피 추가', recommended:'추천 메뉴 — 눌러서 목록에 추가', onYourList:'목록에 담은 메뉴',
toBuy:'장보기 목록', left:n=>`${n}개 남음`, uncheck:'체크 모두 해제', startOver:'처음부터', clearQ:'목록을 모두 지울까요?', clear:'지우기',
emptyList:'아직 비어 있어요. 요리를 고르거나 위에서 항목을 추가하세요.', addItemPh:'항목 추가 (우유, 키친타월…)', addBtn:'추가', addedByYou:'직접 추가', fewer:'줄이기', more:'늘리기', remove:'삭제',
sugBought:'전에 산 것', sugRecipes:'레시피 재료', sugCommon:'자주 사는 품목', sugAdd:x=>`+ “${x}” 추가`, sugTimes:n=>`${n}번`,
saveHist:'구매 기록에 저장', saveTitle:'산 것 저장하기', dateBought:'구매 날짜', onlyChecked:n=>`체크한 항목만 (${n}개)`, everything:n=>`목록 전체 (${n}개)`, clearAfter:'저장 후 목록 비우기', saveN:n=>`${n}개 저장`, savedN:n=>`${n}개를 구매 기록에 저장했어요.`, seeHist:'기록 보기',
histLink:'구매 기록', backGro:'← 장보기 목록', histTitle:'구매 기록', histSub:'장 본 뒤 저장한 기록이에요. 나만 볼 수 있어요.', byDate:'날짜별', byIng:'재료별', histSearch:'재료 검색…', noTrips:'아직 저장한 장보기 기록이 없어요.', noTripsHint:'장을 본 뒤 장보기 목록에서 “구매 기록에 저장”을 누르세요.', goGrocery:'장보기 목록으로',
nItems:n=>`${n}개 항목`, timesBought:n=>`${n}번 구매`, lastBought:d=>`최근 ${d}`, total:'합계', sFreq:'많이 산 순', sRecent:'최근 순', delTripQ:'이 장보기 기록을 삭제할까요?', noMatch:'찾는 항목이 없어요.',
catTitle:'카테고리', catSub:'종류나 카테고리를 고르면 레시피를 볼 수 있어요.', noType:'종류 없음', noneYet:'아직 레시피 없음',
errLoad:'레시피를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해주세요.', errGro:'장보기 목록을 저장하지 못했어요.', errDel:'삭제하지 못했어요.',
loginTitle:'Two Bowls에 오신 걸 환영해요', signupTitle:'계정 만들기', email:'이메일', password:'비밀번호', pwHint:'6자 이상', name:'이름', namePh:'레시피에 표시돼요',
doLogin:'로그인', doSignup:'가입하기', google:'Google로 계속하기', orEmail:'또는 이메일로', toSignup:'처음이세요? 계정 만들기', toLogin:'이미 계정이 있나요? 로그인', forgot:'비밀번호를 잊으셨나요?', sendReset:'재설정 링크 받기',
resetSent:'이메일로 비밀번호 재설정 링크를 보냈어요.', confirmSent:'거의 다 됐어요! 이메일의 확인 링크를 누른 뒤 로그인하세요.',
authErr:m=>m||'문제가 생겼어요. 다시 시도해주세요.', newPw:'새 비밀번호 정하기', setPw:'새 비밀번호 저장', pwSaved:'비밀번호를 바꿨어요.',
gateTitle:'로그인이 필요해요', gateGro:'로그인하면 장보기 목록을 만들고 구매 기록을 남길 수 있어요.', gateAdd:'로그인하면 나만의 레시피를 추가할 수 있어요.', gateSave:'로그인하면 마음에 드는 레시피를 저장할 수 있어요.',
account:'내 계정', menu:'메뉴', closeMenu:'메뉴 닫기', editProfile:'프로필 수정', language:'언어', refLinks:'참고 링크', refPh:'https://…', addLink:'+ 링크 추가', removeLink:'링크 삭제', refHint:'레시피 출처나 참고할 만한 웹사이트·영상 링크', linksSchema:'저장했지만 참고 링크를 쓰려면 데이터베이스 업데이트가 필요해요: Supabase에서 supabase/schema.sql을 다시 실행해주세요.', noBio:'아직 소개가 없어요.', profilePhoto:'프로필 사진', needSchema:'프로필 사진을 쓰려면 데이터베이스 업데이트가 필요해요: Supabase SQL Editor에서 supabase/schema.sql을 다시 실행해주세요.', changePhoto:'사진 바꾸기', addProfilePhoto:'사진 추가', removePhoto2:'삭제', photoUploading:'업로드 중…', photoHintP:'정사각형 사진이 가장 잘 어울려요. 내 레시피와 요리사 페이지에 표시돼요.', yourName:'표시 이름', bio:'소개', bioPh:'휴스턴에 사는 집밥 요리사. 한식을 좋아해요.', saveProfile:'저장', profileSaved:'저장했어요.', logout:'로그아웃', viewMyPage:'내 요리사 페이지 보기',
cookPage:'요리사', noCookRecipes:'아직 공개 레시피가 없어요.', notConfigured:'Two Bowls가 아직 데이터베이스에 연결되지 않았어요. config.js를 채워주세요 (README 참고).' } };
let LANG = 'en'; try { const l = localStorage.getItem('brucipe-lang'); if (l === 'ko' || l === 'en') LANG = l; else if ((navigator.language || '').startsWith('ko')) LANG = 'ko'; } catch (e) {}
const t = (k, ...a) => { const v = T[LANG][k] ?? T.en[k]; return typeof v === 'function' ? v(...a) : v; };

const TYPES = ['Main Dish','Side Dish','Appetizer','Snacks/Desserts','Drinks'];
const KOTYPE = {'Main Dish':'메인 요리','Side Dish':'반찬·사이드','Appetizer':'애피타이저','Snacks/Desserts':'간식·디저트','Drinks':'음료'};
const typeName = x => LANG === 'ko' && KOTYPE[x] || x;
const CATS = ['Korean','Japanese','Chinese','Western','Italian','Mexican','Mediterranean','Thai','Vietnamese','American','Other'];
const KOCAT = {Korean:'한식',Japanese:'일식',Chinese:'중식',Western:'양식',Mediterranean:'지중해식',Italian:'이탈리안',Mexican:'멕시칸',Thai:'태국식',Vietnamese:'베트남식',American:'미국식',Turkish:'튀르키예식',Indian:'인도식',French:'프랑스식',Other:'기타'};
const catName = c => LANG === 'ko' && KOCAT[c] || c;
const catKey = v => { v = v.trim(); for (const k in KOCAT) if (KOCAT[k] === v || k.toLowerCase() === v.toLowerCase()) return k; return v; };

/* ================= state & helpers ================= */
let VIEW='grid'; try{ if(localStorage.getItem('brucipe-view')==='list') VIEW='list'; }catch(e){}
const gridCls = () => 'grid'+(VIEW==='list'?' list':'');
const S = { user:null, me:null, profiles:{}, recipes:[], favs:new Set(), trips:[], pin:{}, loaded:false, err:'',
  gro:{sel:{},chk:{},extra:[]}, scope:'all', type:'All', cat:'All', q:'', gq:'', sort:'new', shuffle:0, scale:1, draft:null,
  hv:'date', hs:'', hsort:'freq', delTrip:null, saveOpen:false, flash:'', svWhat:null, svDate:'', svClear:true, authMode:'login', authMsg:'', authErr:'', after:'' };
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const app = $('#app');
const pURL = p => API ? API.photoUrl(p) : '';
function today(){const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}
function isoToday(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function fmtDate(iso,short){const[y,m,d]=String(iso).slice(0,10).split('-').map(Number);if(!y)return iso;return new Date(y,m-1,d).toLocaleDateString(LANG==='ko'?'ko-KR':'en-US',short?{month:'short',day:'numeric'}:{year:'numeric',month:'short',day:'numeric',weekday:'short'})}
function hash(s){let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0}
const selfName = () => { const u = S.user || {}, m = u.user_metadata || {}; return (m.display_name || m.full_name || m.name || (u.email || '').split('@')[0] || '').trim(); };
const cookName = id => (S.profiles[id] && S.profiles[id].display_name) || (S.user && id === S.user.id && selfName()) || 'Cook';
const AVC=['#1A4532','#2F6B50','#A8652A','#40604F','#8C5A2E','#24573F'];
const avColor = id => AVC[hash(id)%AVC.length];
const avSrc = id => { const a = S.profiles[id] && S.profiles[id].avatar; return !a ? '' : /^https:\/\//.test(a) ? a : pURL(a); };
const avInner = id => { const s = avSrc(id); return s ? `<img src="${esc(s)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : esc([...cookName(id)][0]||'?'); };
const av = (id, cls='') => `<span class="av ${cls}" style="background:${avColor(id||'x')}" aria-hidden="true">${avInner(id)}</span>`;
const mine = r => S.user && r.owner === S.user.id;

/* ================= ingredient parsing ================= */
const FR={'½':.5,'⅓':1/3,'⅔':2/3,'¼':.25,'¾':.75,'⅛':.125,'⅜':.375,'⅝':.625,'⅞':.875};
const UN={};const addU=(c,...w)=>w.forEach(x=>UN[x]=c);
addU('cup','cup','cups','c','컵');
addU('tbsp','tbsp','tbsps','tbs','tbl','tblsp','tablespoon','tablespoons','T','Tbsp','큰술','큰스푼','밥숟가락','숟가락','스푼');
addU('tsp','tsp','tsps','teaspoon','teaspoons','t','작은술','작은스푼','티스푼','찻숟가락');
addU('g','g','gr','gram','grams','그램');addU('kg','kg','kilogram','kilograms','킬로');
addU('ml','ml','mL','milliliter','milliliters','millilitre','millilitres','cc','밀리');addU('l','l','L','liter','liters','litre','litres','리터');
addU('oz','oz','ounce','ounces');addU('lb','lb','lbs','pound','pounds');addU('qt','qt','quart','quarts');addU('pint','pint','pints');
addU('clove','clove','cloves','쪽');addU('can','can','cans','tin','tins','캔','통조림');addU('pinch','pinch','pinches','꼬집');addU('dash','dash','dashes');
addU('slice','slice','slices','조각');addU('bunch','bunch','bunches','단');addU('pack','pack','packs','package','packages','pkg','packet','packets','팩');
addU('stalk','stalk','stalks','대');addU('pc','piece','pieces','pc','pcs','ea','개','알');addU('sheet','sheet','sheets','장');addU('head','head','heads','통');
addU('sprig','sprig','sprigs');addU('handful','handful','handfuls','줌');addU('box','box','boxes','박스','상자');addU('bag','bag','bags','봉지','봉');
addU('bottle','bottle','bottles','병');addU('jar','jar','jars');addU('block','block','blocks','모');addU('bowl','bowl','bowls','그릇','공기');
addU('stick','stick','sticks');addU('container','container','containers','tub','tubs');addU('carton','carton','cartons');addU('bulb','bulb','bulbs');
addU('leaf','leaf','leaves','잎');addU('strip','strip','strips');addU('fillet','fillet','fillets');addU('scoop','scoop','scoops');addU('drop','drop','drops','방울');
addU('cube','cube','cubes');addU('knob','knob','knobs');addU('root','root','roots','뿌리');addU('whole','마리');addU('chunk','chunk','chunks','덩이','덩어리');
const UKEYS=Object.keys(UN).sort((a,b)=>b.length-a.length);
const KOU={tbsp:'큰술',tsp:'작은술',cup:'컵',pc:'개',clove:'쪽',handful:'줌',pinch:'꼬집',block:'모',bag:'봉지',pack:'팩',bottle:'병',can:'캔',sheet:'장',stalk:'대',root:'뿌리',bowl:'그릇',chunk:'덩이',slice:'조각',head:'통',bunch:'단',box:'박스',whole:'마리',leaf:'잎',drop:'방울',jar:'병'};
const NOPL=new Set(['tbsp','tsp','g','kg','ml','l','oz','lb','qt','pc']);
function uName(u,q){if(!u)return'';if(LANG==='ko'&&KOU[u])return KOU[u];if(u==='whole')return'whole';if(q>1&&!NOPL.has(u))return/(x|ch|sh|s)$/.test(u)?u+'es':u==='leaf'?'leaves':u+'s';return u}
function unitAt(s){for(const k of UKEYS){let hit=s.startsWith(k);if(!hit&&/^[a-z]+$/.test(k)&&k.length>1)hit=s.slice(0,k.length).toLowerCase()===k;
 if(hit){const nx=s.charAt(k.length);if(nx&&/[A-Za-z가-힣]/.test(nx))continue;return[UN[k],k.length+(nx==='.'?1:0)]}}return null}
const NUM='(\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d*\\.?\\d+)';
const SEP='(?:\\s*[-–—~]\\s*|\\s+(?:to|or)\\s+|\\s*에서\\s*)';
const LEAD=new RegExp('^'+NUM+'(?:'+SEP+NUM+')?\\s*');
const ANY=new RegExp(NUM+'(?:'+SEP+NUM+')?\\s*','g');
function num(s){s=s.trim();let m;if(m=s.match(/^(\d+)\s+(\d+)\/(\d+)$/))return +m[1]+m[2]/m[3];if(m=s.match(/^(\d+)\/(\d+)$/))return m[1]/m[2];return parseFloat(s)}
function parseIng(line){
 const raw=String(line??'').trim().replace(/^[-•*·▢□☐]\s*/,'');if(!raw)return null;
 let s=raw.replace(/(\d)?\s*([½⅓⅔¼¾⅛⅜⅝⅞])/g,(_,d,f)=>' '+((d?+d:0)+FR[f])+' ').replace(/큰\s+술/g,'큰술').replace(/작은\s+술/g,'작은술').replace(/\s+/g,' ').trim();
 const done=(q,q2,u,n)=>({q,q2:q2!=null&&q2>q?q2:null,u,n:n.replace(/^[,:\s]+|[,:\s]+$/g,'')||raw,t:raw});
 let m=s.match(LEAD);
 if(m&&!/^%/.test(s.slice(m[0].length))){let rest=s.slice(m[0].length),u='';const ua=unitAt(rest);if(ua){u=ua[0];rest=rest.slice(ua[1]).trim()}
  rest=rest.replace(/^of\s+/i,'');if(rest||u)return done(num(m[1]),m[2]?num(m[2]):null,u,rest)}
 const all=[...s.matchAll(ANY)];
 for(let i=all.length-1;i>=0;i--){const x=all[i];const name=s.slice(0,x.index).trim();if(!name)continue;
  let tail=s.slice(x.index+x[0].length).trim(),u='';const ua=unitAt(tail);if(ua){u=ua[0];tail=tail.slice(ua[1]).trim()}
  if(!tail||/^\(.*\)$/.test(tail))return done(num(x[1]),x[2]?num(x[2]):null,u,name+(tail?' '+tail:''));break}
 return{q:null,q2:null,u:'',n:raw,t:raw}}
function fmtQ(q){if(q==null||isNaN(q))return'';const w=Math.floor(q+1e-9),f=q-w;
 const fr=[[0,''],[.125,'⅛'],[.25,'¼'],[1/3,'⅓'],[.375,'⅜'],[.5,'½'],[.625,'⅝'],[2/3,'⅔'],[.75,'¾'],[.875,'⅞'],[1,'']];
 let best=fr[0];for(const x of fr)if(Math.abs(f-x[0])<Math.abs(f-best[0]))best=x;
 if(Math.abs(f-best[0])>.04)return String(Math.round(q*100)/100);
 const W=best[0]===1?w+1:w;return(W?W:'')+(best[1]?(W?' ':'')+best[1]:'')||'0'}
function amt(q,q2,u){if(q==null)return'';const a=fmtQ(q)+(q2!=null?'–'+fmtQ(q2):'');const un=uName(u,q2??q);return un?(/[가-힣]/.test(un)?a+un:a+' '+un):a}
const oldText=i=>[fmtQ(i.q),i.q2!=null?'to '+fmtQ(i.q2):'',i.u,i.n].filter(Boolean).join(' ');
const ingsOf=r=>(r.ingredients||[]).map(i=>parseIng(typeof i==='string'?i:(i.t||oldText(i)))).filter(Boolean);

/* Paste-text recipe reader (no AI): finds the title, ingredients and steps sections */
function parseRecipeText(txt){
 const lines=String(txt).split(/\r?\n/).map(l=>l.replace(/\s+/g,' ').trim()).filter(Boolean);
 const isIng=l=>/^(ingredients?|재료|준비물|필요한\s*재료)\b[:：]?/i.test(l)&&l.length<40;
 const isStep=l=>/^(instructions?|directions?|method|steps|preparation|how to make( it)?|만드는\s*법|조리\s*(순서|방법)|요리\s*(순서|방법)|만들기)\b[:：]?/i.test(l)&&l.length<40;
 const isNote=l=>/^(notes?|tips?|팁|메모)\b[:：]?/i.test(l)&&l.length<30;
 const ii=lines.findIndex(isIng), si=lines.findIndex(isStep);
 let title=lines[0]||'', ing=[], steps=[], notes=[];
 const meta={time:null,servings:null};
 for(const l of lines){let m;if(!meta.time&&(m=l.match(/(?:total|cook|조리)\s*(?:time|시간)?[^\d]{0,12}(\d+)\s*(?:hours?|hrs?|시간)?\s*(?:(\d+)\s*(?:min|분))?/i))){meta.time=m[2]?(+m[1])*60+(+m[2]):/hour|hr|시간/i.test(l)?+m[1]*60:+m[1]}
  if(!meta.servings&&(m=l.match(/(?:serves|servings|yield|makes)\D{0,6}(\d+)|(\d+)\s*인분/i)))meta.servings=+(m[1]||m[2])}
 if(ii>=0){const end=[si,...lines.map((l,i)=>i>ii&&isNote(l)?i:-1)].filter(x=>x>ii).sort((a,b)=>a-b)[0]??lines.length;
  ing=lines.slice(ii+1,end);if(ii>0)title=lines[0];
  if(si>ii){let send=lines.findIndex((l,i)=>i>si&&isNote(l));if(send<0)send=lines.length;steps=lines.slice(si+1,send);notes=send<lines.length?lines.slice(send+1):[]}}
 else{for(const l of lines.slice(1)){const p=parseIng(l);if(p&&p.q!=null&&l.length<80&&!/[.。]$/.test(l))ing.push(l);else if(l.length>25)steps.push(l)}}
 ing=ing.filter(l=>!/^(for the|for )\S.*:$/i.test(l)).map(l=>l.replace(/^[-•*·▢□☐]\s*/,''));
 steps=steps.map(l=>l.replace(/^\s*(step\s*)?\d+[.):]\s*/i,'').replace(/^[-•*·]\s*/,'')).filter(l=>l&&!isNote(l));
 return{title:title.replace(/^(recipe|레시피)[:：]\s*/i,'').slice(0,120),ingredients:ing,steps,notes:notes.join(' ').slice(0,1000),...meta}}

/* ================= common bits ================= */
function lvl(n){n=+n||1;const L=t('lv');return`<span class="lvl" title="${L[n]}">${[1,2,3].map(i=>`<i class="${i<=n?'f':''}"></i>`).join('')}<span style="margin-left:4px">${L[n]}</span></span>`}
function ph(r){const p=(r.photos||[])[0];
 if(p)return`<img src="${esc(pURL(p))}" alt="${esc(r.title)}" loading="lazy">`;
 const hue=hash(r.category||r.title||'x')%360;
 return`<svg viewBox="0 0 400 300" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="300" fill="hsl(${hue} 70% 88%)"/><ellipse cx="200" cy="250" rx="150" ry="22" fill="hsl(${hue} 40% 70%)"/><path d="M70 160h260a130 90 0 0 1-260 0z" fill="hsl(${hue} 65% 52%)"/><path d="M70 160h260a130 90 0 0 1-12 38H82a130 90 0 0 1-12-38z" fill="hsl(${hue} 70% 62%)"/><ellipse cx="200" cy="160" rx="130" ry="18" fill="hsl(${hue} 50% 30%)"/><circle cx="160" cy="154" r="16" fill="#ffd25c"/><circle cx="232" cy="156" r="13" fill="#ff7a5c"/><circle cx="200" cy="150" r="11" fill="#7cc576"/><path d="M160 115c0-18 18-18 18-36M210 115c0-18 18-18 18-36" stroke="hsl(${hue} 30% 55%)" stroke-width="6" fill="none" stroke-linecap="round"/></svg>`}
const tcLine=r=>[r.type?typeName(r.type):'',r.category?catName(r.category):''].filter(Boolean).join(' · ');
function meta(r){const c=tcLine(r);return`<div class="meta">${lvl(r.level)}${r.time_min?`<span>${esc(r.time_min)} ${t('min')}</span>`:''}</div>${c?`<div class="meta" style="margin-top:2px"><span>${esc(c)}</span></div>`:''}`}
const byLine=r=>`<div class="by">${av(r.owner)}<span>${esc(cookName(r.owner))}</span>${r.is_public===false?' 🔒':''}</div>`;
function card(r){const ln2=[t('lv')[+r.level||1],r.time_min?r.time_min+' '+t('min'):'',tcLine(r),cookName(r.owner)].filter(Boolean).join(' · ');return`<a class="card" href="#r-${esc(r.id)}"><div class="ph">${ph(r)}</div><div class="bd"><h3>${esc(r.title)}</h3><div class="ln2">${esc(ln2)}</div>${meta(r)}${byLine(r)}</div></a>`}
function emptyArt(){return`<svg viewBox="0 0 300 200" aria-hidden="true"><ellipse cx="150" cy="178" rx="110" ry="14" fill="var(--line)"/><rect x="60" y="90" width="180" height="80" rx="30" fill="var(--tom)"/><rect x="40" y="82" width="220" height="16" rx="8" fill="var(--ink)"/><rect x="28" y="110" width="34" height="12" rx="6" fill="var(--ink)"/><rect x="238" y="110" width="34" height="12" rx="6" fill="var(--ink)"/><path d="M115 70c0-16 16-16 16-32M150 70c0-16 16-16 16-32M185 70c0-16 16-16 16-32" stroke="var(--soft)" stroke-width="5" fill="none" stroke-linecap="round"/></svg>`}
function notice(){return S.err?`<div class="g"><div class="wrap"><p class="msg err" style="margin-top:14px">${esc(S.err)}</p></div></div>`:''}
function matches(r,q){q=q.toLowerCase().trim();if(!q)return true;return[r.title,r.type,typeName(r.type||''),r.category,catName(r.category||''),cookName(r.owner),...ingsOf(r).map(i=>i.n)].join(' ').toLowerCase().includes(q)}
const SRCH=`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>`;
function gate(msg){return`<section class="b g"><div class="wrap gate">${emptyArt()}<h2 style="margin:10px 0">${t('gateTitle')}</h2><p>${msg}</p><div class="acts" style="justify-content:center"><button class="btn red" data-auth="login">${t('doLogin')}</button><button class="btn ghost" data-auth="signup">${t('doSignup')}</button></div></div></section>`}

/* ================= views ================= */
function pickSpotlight(){
 const pub=S.recipes.filter(r=>r.is_public!==false);if(!pub.length)return null;
 const pinned=S.pin&&S.pin.recipe_id&&pub.find(r=>r.id===S.pin.recipe_id);if(pinned)return{r:pinned,pinned:true};
 const pool=pub.filter(r=>(r.photos||[]).length).length>=3?pub.filter(r=>(r.photos||[]).length):pub;
 const sorted=[...pool].sort((a,b)=>a.id<b.id?-1:1);return{r:sorted[(hash(today())+S.shuffle)%sorted.length],pinned:false}}
function vHome(){
 const rs=S.recipes,pub=rs.filter(r=>r.is_public!==false),sp=pickSpotlight();
 const recent=[...pub].sort((a,b)=>(b.created_at||'').localeCompare(a.created_at||'')).slice(0,8);
 const cookIds=[...new Set(pub.map(r=>r.owner))];const cnt=id=>pub.filter(r=>r.owner===id).length;
 let spot='';
 if(sp){const r=sp.r,others=pub.filter(x=>x.owner===r.owner&&x.id!==r.id).slice(0,6),p=S.profiles[r.owner]||{};
  spot=`<section class="b g"><div class="wrap"><div class="row"><h2>${t('spotlight')}</h2>${rs.length>1&&!sp.pinned?`<button class="btn sm ghost" id="shuf">↻</button>`:''}</div>
  <div class="spot"><a class="ph" href="#r-${esc(r.id)}">${ph(r)}</a><div class="bd"><span class="tag">${sp.pinned?t('spotPinned'):t('spotTag')}</span>
  <a href="#r-${esc(r.id)}" style="color:inherit;text-decoration:none"><h2 style="font-size:clamp(26px,3.4vw,36px)">${esc(r.title)}</h2></a>${meta(r)}
  ${r.notes?`<p style="margin:0;color:var(--soft)">${esc(r.notes.length>160?r.notes.slice(0,157)+'…':r.notes)}</p>`:''}
  <a class="cook" href="#u-${esc(r.owner)}" style="color:inherit;text-decoration:none">${av(r.owner)}<div><b>${esc(cookName(r.owner))}</b><div class="note">${esc(p.bio||t('cookRecipes',cnt(r.owner)))}</div></div></a>
  ${others.length?`<div><p class="note" style="margin:0 0 6px;font-weight:600">${esc(t('moreFrom',cookName(r.owner)))}</p><div class="mini">${others.map(o=>`<a href="#r-${esc(o.id)}"><div class="ph">${ph(o)}</div>${esc(o.title)}</a>`).join('')}</div></div>`:''}
  </div></div></div></section>`}
 return`<header class="hero g"><div class="wrap" style="grid-template-columns:minmax(0,1fr)">
 <div><h1>${t('heroTitle')}</h1><p>${pub.length?t('heroSub',pub.length):t('heroEmpty')}</p>
 <form class="search" id="hs">${SRCH}<input id="hq" type="search" placeholder="${t('searchPh')}" aria-label="${t('searchPh')}"></form>
</div>
 </div></header>${notice()}${spot}
 ${cookIds.length>1?`<section class="b g" style="padding-top:0"><div class="wrap"><div class="row"><h2>${t('cooks')}</h2></div><div class="cooks">${cookIds.sort((a,b)=>cnt(b)-cnt(a)).map(id=>`<a href="#u-${esc(id)}">${av(id)}${esc(cookName(id))}<br><small>${t('cookRecipes',cnt(id))}</small></a>`).join('')}</div></div></section>`:''}
 ${recent.length?`<section class="b g" style="padding-top:0"><div class="wrap"><div class="row"><h2>${t('recent')}</h2><a href="#explore" class="btn sm ghost">${t('seeAll')}</a></div><div class="${gridCls()}">${recent.map(card).join('')}</div></div></section>`
 :S.loaded?`<section class="b g"><div class="wrap empty"><h3>${t('noRecipes')}</h3><p>${t('noRecipesHint')}</p></div></section>`:''}`}

const SORTS={new:(a,b)=>(b.created_at||'').localeCompare(a.created_at||''),az:(a,b)=>a.title.localeCompare(b.title),easy:(a,b)=>(a.level||1)-(b.level||1)||a.title.localeCompare(b.title),hard:(a,b)=>(b.level||1)-(a.level||1)||a.title.localeCompare(b.title)};
const inBook=r=>S.user&&(mine(r)||S.favs.has(r.id));
const others=r=>!S.user||!mine(r);
const VIEWSW=()=>`<div class="seg viewsw" role="group" aria-label="${t('viewL')}"><button type="button" data-view="grid" class="${VIEW==='grid'?'on':''}" aria-pressed="${VIEW==='grid'}" aria-label="${t('viewGrid')}" title="${t('viewGrid')}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg></button><button type="button" data-view="list" class="${VIEW==='list'?'on':''}" aria-pressed="${VIEW==='list'}" aria-label="${t('viewList')}" title="${t('viewList')}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="5" height="5" rx="1"/><rect x="3.5" y="14" width="5" height="5" rx="1"/><path d="M12 6.5h8.5M12 9.5h5M12 15.5h8.5M12 18.5h5"/></svg></button></div>`;
function vList(kind){
 if(kind==='book'&&!S.user)return gate(t('gateAdd'));
 const base=S.recipes.filter(kind==='book'?inBook:others);
 const tyOk=r=>S.type==='All'||(S.type==='none'?!TYPES.includes(r.type):r.type===S.type);
 const types=['All',...TYPES.filter(x=>base.some(r=>r.type===x)),...(base.some(r=>!TYPES.includes(r.type))?['none']:[])];
 const cats=['All',...[...new Set(base.filter(tyOk).map(r=>r.category||'Other'))].sort((a,b)=>catName(a).localeCompare(catName(b)))];
 if(!types.includes(S.type))S.type='All';if(!cats.includes(S.cat))S.cat='All';
 const rs=base.filter(r=>tyOk(r)&&(S.cat==='All'||(r.category||'Other')===S.cat)&&matches(r,S.q)).sort(SORTS[S.sort]);
 const opt=(v,l,cur)=>`<option value="${esc(v)}"${v===cur?' selected':''}>${esc(l)}</option>`;
 const dd=(id,label,html)=>`<label class="dd"><span>${label}</span><select id="${id}">${html}</select></label>`;
 const empty=kind==='book'?(base.length?`<h3>${t('nothing')}</h3><p>${t('nothingHint')}</p>`:emptyArt()+`<h3>${t('bookEmpty')}</h3><p>${t('bookEmptyHint')}</p><div class="acts" style="justify-content:center"><a class="btn red" href="#add">${t('add')}</a><a class="btn ghost" href="#explore">${t('explore')}</a></div>`)
  :(base.length?`<h3>${t('nothing')}</h3><p>${t('nothingHint')}</p>`:emptyArt()+`<h3>${t('exploreEmpty')}</h3>`);
 return`${notice()}<section class="b g"><div class="wrap"><div class="row"><div><h1>${kind==='book'?t('recipes'):t('explore')}</h1><p class="note" style="margin:6px 0 0">${kind==='book'?t('bookSub'):t('exploreSub')}</p></div>${kind==='book'?`<a class="btn red sm" href="#add">${t('add')}</a>`:''}</div>
 <div class="tools"><div class="search">${SRCH}<input id="lq" type="search" value="${esc(S.q)}" placeholder="${t('searchNameIng')}" aria-label="${t('searchNameIng')}" style="border-color:var(--line)"></div>${VIEWSW()}</div>
 <div class="filters">${dd('sort',t('sortL2'),[['new',t('sNew')],['az',t('sAz')],['easy',t('sEasy')],['hard',t('sHard')]].map(([v,l])=>opt(v,l,S.sort)).join(''))}
 ${dd('ftype',t('typeL2'),types.map(x=>opt(x,x==='All'?t('allTypes'):x==='none'?t('noType'):typeName(x),S.type)).join(''))}
 ${dd('fcat',t('catL3'),cats.map(c=>opt(c,c==='All'?t('allCats'):catName(c),S.cat)).join(''))}</div>
 ${rs.length?`<div class="${gridCls()}">${rs.map(card).join('')}</div>`:`<div class="empty">${empty}</div>`}
 </div></section>`}
function vSearch(){
 const q=S.q.trim();const hit=r=>matches(r,q);
 const my=S.user?S.recipes.filter(r=>inBook(r)&&hit(r)).sort(SORTS.az):[];const ot=S.recipes.filter(r=>others(r)&&!(S.user&&S.favs.has(r.id))&&hit(r)).sort(SORTS.az);
 const sec=(title,list)=>`<div class="row" style="margin-top:28px"><h2>${title} <span class="note" style="font-size:15px;font-weight:600">${list.length}</span></h2></div>${list.length?`<div class="${gridCls()}">${list.map(card).join('')}</div>`:`<p class="note">${t('noMatch')}</p>`}`;
 return`${notice()}<section class="b g"><div class="wrap"><form class="search" id="ss">${SRCH}<input id="sq" type="search" value="${esc(S.q)}" placeholder="${t('searchPh')}" aria-label="${t('searchPh')}" style="border-color:var(--line)"></form>
 ${q?`<h1 style="margin-top:24px;font-size:clamp(26px,4vw,38px)">${esc(t('searchTitle',q))}</h1>${S.user?sec(t('fromMine'),my):''}${sec(t('fromOthers'),ot)}`:''}
 </div></section>`}

function vCook(id){
 const p=S.profiles[id];const rs=S.recipes.filter(r=>r.owner===id).sort((a,b)=>(b.created_at||'').localeCompare(a.created_at||''));
 if(!p&&!rs.length)return`<section class="b g"><div class="wrap empty">${S.loaded?`<h3>${t('notFound')}</h3>`:`<h3>${t('loading')}</h3>`}</div></section>`;
 return`${notice()}<section class="b g"><div class="wrap"><div class="cook" style="border:0;padding:0;margin-bottom:24px">${av(id).replace('class="av ','class="av big ')}<div><span class="note">${t('cookPage')}</span><h1>${esc(cookName(id))}</h1>${p&&p.bio?`<p style="margin:6px 0 0">${esc(p.bio)}</p>`:''}<div class="note" style="margin-top:4px">${t('cookRecipes',rs.length)}</div></div></div>
 ${rs.length?`<div class="${gridCls()}">${rs.map(card).join('')}</div>`:`<p class="note">${t('noCookRecipes')}</p>`}</div></section>`}

function vRecipe(id){
 const r=S.recipes.find(x=>x.id===id);
 if(!r)return`<section class="b g"><div class="wrap empty">${S.loaded?`<h3>${t('notFound')}</h3><p><a href="#recipes">${t('back')}</a></p>`:`<h3>${t('loading')}</h3>`}</div></section>`;
 const ps=r.photos||[],k=S.scale,inList=!!S.gro.sel[r.id],own=mine(r),fav=S.favs.has(r.id),admin=S.me&&S.me.is_admin,isPin=S.pin&&S.pin.recipe_id===r.id;
 const refs=(Array.isArray(r.links)&&r.links.length?r.links:r.source?[r.source]:[]).filter(u=>/^https?:\/\//.test(u)).map(u=>{let h=u;try{h=new URL(u).hostname.replace(/^www\./,'')}catch(e){}return{u,h}});
 return`${notice()}<section class="b g"><div class="wrap">
 <div class="rtop"><a href="${inBook(r)?'#recipes':'#explore'}" style="color:var(--soft)">${inBook(r)?t('backBook'):t('backExplore')}</a>${own?`<div class="kebab"><button type="button" class="btn ghost sm" id="kebab" aria-label="${t('more')}" aria-haspopup="menu" aria-expanded="false"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button><div class="kmenu" id="kmenu" role="menu" hidden><a role="menuitem" href="#edit-${esc(r.id)}">${t('edit')}</a><button type="button" role="menuitem" id="del" class="danger">${t('del')}</button></div></div>`:''}</div>
 <div class="rhead"><div><div class="gal" id="gal" tabindex="0">${ps.length?ps.map(p=>`<div><img src="${esc(pURL(p))}" alt="${esc(r.title)}"></div>`).join(''):`<div>${ph(r)}</div>`}</div>
 ${ps.length>1?`<div class="galnav"><button class="btn sm ghost" data-g="-1" aria-label="${t('prevPh')}">‹</button><button class="btn sm ghost" data-g="1" aria-label="${t('nextPh')}">›</button></div>`:''}</div>
 <div><span class="note">${esc(tcLine(r))}</span><h1 style="margin-top:6px">${esc(r.title)}</h1>
 <a class="by" href="#u-${esc(r.owner)}" style="text-decoration:none;font-size:15px;margin-top:10px">${av(r.owner)}<span>${esc(t('byCook',cookName(r.owner)))}</span></a>
 ${r.is_public===false?`<p class="note" style="margin:6px 0 0">🔒 ${t('private')}</p>`:''}
 <div class="stats"><div class="stat"><small>${t('level')}</small><b>${lvl(r.level)}</b></div><div class="stat"><small>${t('time')}</small><b>${r.time_min?esc(r.time_min)+' '+t('min'):'—'}</b></div><div class="stat"><small>${t('serves')}</small><b>${r.servings?esc(fmtQ(r.servings*k)):'—'}</b></div></div>
 ${r.notes?`<p>${esc(r.notes)}</p>`:''}
 <div class="acts"><button class="btn red" id="togg">${inList?t('onList'):t('addList')}</button><button class="btn ghost" id="share"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v14"/></svg><span>${t('share')}</span></button>
 ${own?'':`<button class="btn ghost heart ${fav?'on':''}" id="fav">${fav?t('saved'):t('save')}</button>`}
 ${admin&&r.is_public!==false?`<button class="btn ghost" id="pin">${isPin?t('unpin'):t('pin')}</button>`:''}</div>
 <div id="delc" hidden class="msg err" style="margin-top:12px">${esc(t('delQ',r.title))} <button class="btn sm red" id="dely">${t('del')}</button> <button class="btn sm ghost" id="deln">${t('keep')}</button></div>
 ${refs.length?`<div class="refs"><span class="note">${t('refLinks')}</span>${refs.map(x=>`<a href="${esc(x.u)}" target="_blank" rel="noopener nofollow">${esc(x.h)} ↗</a>`).join('')}</div>`:''}
 </div></div>
 <div class="two"><div class="paper"><div class="row" style="margin:0"><h2>${t('ingredients')}</h2><div class="seg" role="group" aria-label="${t('scale')}">${[.5,1,2,3].map(x=>`<button data-k="${x}" class="${x===k?'on':''}">${x===.5?'½':x}×</button>`).join('')}</div></div>
 <ul class="ing">${ingsOf(r).map(i=>`<li><span class="q">${esc(amt(i.q!=null?i.q*k:null,i.q2!=null?i.q2*k:null,i.u))}</span><span>${esc(i.n)}</span></li>`).join('')||`<li>${t('noIng')}</li>`}</ul></div>
 <div><h2>${t('how')}</h2><ol class="steps">${(r.steps||[]).map(s=>`<li><div style="padding-top:5px">${esc(s)}</div></li>`).join('')||`<li><div>${t('noSteps')}</div></li>`}</ol></div></div>
 </div></section>`}

function vForm(id){
 if(!S.user)return gate(t('gateAdd'));
 const r=id?S.recipes.find(x=>x.id===id):null;
 if(id&&!r)return vRecipe(id);
 if(r&&!mine(r))return vRecipe(id);
 if(!S.draft||S.draft._for!==(id||'new')){
  S.draft=r?{_for:id,title:r.title,type:r.type||'',category:catName(r.category||''),level:r.level||1,time:r.time_min||'',servings:r.servings||'',ing:ingsOf(r).map(i=>i.t).join('\n'),steps:(r.steps||[]).join('\n'),notes:r.notes||'',source:r.source||'',links:(Array.isArray(r.links)&&r.links.length?[...r.links]:r.source?[r.source]:['']),photos:[...(r.photos||[])],pub:r.is_public!==false}
  :{_for:'new',title:'',type:'Main Dish',category:'',level:1,time:'',servings:'',ing:'',steps:'',notes:'',source:'',links:[''],photos:[],pub:true}}
 const d=S.draft;
 const catOpts=[...new Set([...CATS,...S.recipes.map(x=>x.category).filter(Boolean)])].map(c=>`<option value="${esc(catName(c))}">`).join('');
 return`<section class="b g"><div class="wrap"><h1 style="margin-bottom:20px">${r?t('editRecipe'):t('newRecipe')}</h1>
 <form class="form" id="rf">
 <div class="import"><h3 style="margin-bottom:10px">${t('fillTitle')}</h3>
  <div class="r"><input id="imurl" type="url" placeholder="${t('urlPh')}" value="${esc(d.source)}"><button type="button" class="btn" id="imgo">${t('fillIn')}</button></div>
  <p class="hint">${t('fillHint')}</p>
  <details style="margin-top:8px"><summary style="cursor:pointer;font-weight:600">${t('pasteOr')}</summary><textarea id="imtxt" inputmode="text" autocapitalize="sentences" autocorrect="on" spellcheck="true" style="margin-top:8px;min-height:120px" placeholder="${t('pastePh')}"></textarea><button type="button" class="btn sm" id="imtgo" style="margin-top:8px">${t('fillText')}</button></details>
  <p id="imst" class="msg" hidden style="margin-top:10px"></p></div>
 <div><label for="f-title">${t('title')}</label><input id="f-title" type="text" inputmode="text" autocapitalize="sentences" autocorrect="on" spellcheck="true" required maxlength="120" value="${esc(d.title)}" placeholder="${t('titlePh')}"></div>
 <div><label>${t('refLinks')}</label><div class="reflinks">${d.links.map((u,i)=>`<div class="refrow"><input class="reflink" id="ref-${i}" type="url" inputmode="url" maxlength="500" placeholder="${t('refPh')}" aria-label="${t('refLinks')} ${i+1}" value="${esc(u)}"><button type="button" class="btn sm ghost" data-rmlink="${i}" aria-label="${t('removeLink')}">×</button></div>`).join('')}</div>
 <button type="button" class="btn sm ghost" id="addlink" style="margin-top:8px">${t('addLink')}</button><p class="hint">${t('refHint')}</p></div>
 <div><label>${t('typeL')}</label><div class="chips" style="flex-wrap:wrap">${TYPES.map(x=>`<button type="button" class="chip ${d.type===x?'on':''}" data-ty="${esc(x)}">${esc(typeName(x))}</button>`).join('')}</div></div>
 <div class="f2"><div><label for="f-cat">${t('catL2')}</label><input id="f-cat" type="text" inputmode="text" autocapitalize="sentences" autocorrect="on" spellcheck="true" list="catl" maxlength="40" value="${esc(d.category)}" placeholder="${t('catPh')}"><datalist id="catl">${catOpts}</datalist></div>
 <div><label for="f-time">${t('totalTime')}</label><input id="f-time" type="number" min="0" inputmode="numeric" value="${esc(d.time)}" placeholder="30"></div>
 <div><label for="f-serv">${t('servings')}</label><input id="f-serv" type="number" min="0" step="0.5" inputmode="decimal" value="${esc(d.servings)}" placeholder="2"></div></div>
 <div><label>${t('cookLevel')}</label><div class="lvpick" id="lvp">${[1,2,3].map(n=>`<button type="button" data-l="${n}" class="${d.level==n?'on':''}">${lvl(n)}</button>`).join('')}</div></div>
 <div><label>${t('photos')}</label><div class="thumbs" id="thumbs">${d.photos.map((p,i)=>`<div class="thumb"><img src="${esc(pURL(p))}" alt=""><button type="button" data-rm="${i}" aria-label="${t('removePhoto')}">×</button></div>`).join('')}<label class="drop" for="f-ph" style="margin:0">${t('addPhoto')}</label></div><input id="f-ph" type="file" accept="image/*" multiple hidden><p class="hint" id="phst">${t('photoHint')}</p></div>
 <div><label for="f-ing">${t('ingLabel')}</label><textarea id="f-ing" inputmode="text" autocapitalize="sentences" autocorrect="on" spellcheck="true" placeholder="${esc(t('ingPh'))}">${esc(d.ing)}</textarea><p class="hint">${t('ingHint')}</p></div>
 <div><label for="f-steps">${t('stepsLabel')}</label><textarea id="f-steps" inputmode="text" autocapitalize="sentences" autocorrect="on" spellcheck="true" style="min-height:180px" placeholder="${esc(t('stepsPh'))}">${esc(d.steps)}</textarea></div>
 <div><label for="f-notes">${t('notes')}</label><textarea id="f-notes" inputmode="text" autocapitalize="sentences" autocorrect="on" spellcheck="true" style="min-height:80px" maxlength="4000" placeholder="${t('notesPh')}">${esc(d.notes)}</textarea></div>
 <div><label>${t('visL')}</label><div class="vis"><button type="button" class="chip ${d.pub?'on':''}" data-pub="1">🌐 ${t('visPublic')}</button><button type="button" class="chip ${d.pub?'':'on'}" data-pub="0">🔒 ${t('visPrivate')}</button></div></div>
 <p id="fst" class="msg err" hidden></p>
 <div class="acts"><button class="btn red" type="submit" id="save">${r?t('saveChanges'):t('saveRecipe')}</button><a class="btn ghost" href="${r?'#r-'+esc(r.id):'#home'}" id="cancel">${t('cancel')}</a></div>
 </form></div></section>`}

function groItems(){const m=new Map();
 for(const[id,k]of Object.entries(S.gro.sel)){const r=S.recipes.find(x=>x.id===id);if(!r)continue;
  for(const i of ingsOf(r)){const nm=(i.n||'').replace(/,.*$/,'').trim();const key=nm.toLowerCase()+'|'+(i.u||'');
   const e=m.get(key)||{key,n:nm,u:i.u||'',q:0,q2:0,rng:false,hasQ:false,from:new Set()};
   if(i.q!=null){e.q+=i.q*k;e.q2+=(i.q2??i.q)*k;e.hasQ=true;if(i.q2!=null)e.rng=true}e.from.add(r.title);m.set(key,e)}}
 return[...m.values()].sort((a,b)=>a.n.localeCompare(b.n))}
function vGro(){
 if(!S.user)return gate(t('gateGro'));
 const sel=S.gro.sel,items=groItems(),ex=S.gro.extra||[];
 const left=items.filter(i=>!S.gro.chk[i.key]).length+ex.filter(e=>!e.done).length;
 const q=S.gq.trim(),nSel=S.recipes.filter(r=>sel[r.id]).length;
 let dishes,dHead='';
 if(q)dishes=S.recipes.filter(r=>matches(r,q)).sort((a,b)=>(sel[b.id]?1:0)-(sel[a.id]?1:0)||a.title.localeCompare(b.title)).slice(0,30);
 else if(nSel){dishes=S.recipes.filter(r=>sel[r.id]).sort((a,b)=>a.title.localeCompare(b.title));dHead=t('onYourList')}
 else{const sd=hash(today());const pool=S.recipes.filter(r=>mine(r)||S.favs.has(r.id));const src=pool.length>=4?pool:S.recipes;dishes=[...src].sort((a,b)=>(hash(a.id+sd)%997)-(hash(b.id+sd)%997)).slice(0,4);dHead=t('recommended')}
 const nChk=items.filter(i=>S.gro.chk[i.key]).length+ex.filter(e=>e.done).length,nAll=items.length+ex.length;
 const svWhat=S.svWhat||(nChk?'chk':'all'),svN=svWhat==='chk'&&nChk?nChk:nAll;
 return`${notice()}<section class="b g"><div class="wrap"><div class="row"><div><h1>${t('groTitle2')}</h1><p class="note" style="margin:8px 0 0">${t('groSub')}</p></div><a class="btn ghost sm" href="#history"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>${t('histLink')}${S.trips.length?` (${S.trips.length})`:''}</a></div>
 <div class="gro"><div><h3 style="margin-bottom:12px">${t('making')}</h3>
 ${S.recipes.length?`<div class="search" style="margin-bottom:12px">${SRCH}<input id="gq" type="search" value="${esc(S.gq)}" placeholder="${t('dishSearch')}" aria-label="${t('dishSearch')}" style="border-color:var(--line)"></div>
 ${dHead?`<p class="note" style="margin:0 0 8px;font-weight:600">${dHead}</p>`:''}
 <ul class="pickl">${dishes.map(r=>`<li><input type="checkbox" id="gs-${esc(r.id)}" data-sel="${esc(r.id)}" ${sel[r.id]?'checked':''}><label for="gs-${esc(r.id)}" style="margin:0;font-size:16px">${esc(r.title)}<small style="display:block;color:var(--soft);font-weight:400">${esc([tcLine(r),mine(r)?'':cookName(r.owner)].filter(Boolean).join(' · '))}</small></label>
 ${sel[r.id]?`<div class="mult"><button data-m="${esc(r.id)}" data-d="-1" aria-label="${t('fewer')}">−</button><b style="min-width:2.4em;text-align:center">${fmtQ(sel[r.id])}×</b><button data-m="${esc(r.id)}" data-d="1" aria-label="${t('more')}">+</button></div>`:'<span></span>'}</li>`).join('')}</ul>
 ${q?`<div class="msg" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-top:8px">${dishes.length?'':`<span>${esc(t('noDish',q))}</span>`}<button class="btn sm red" id="gqadd">${esc(t('addAsItem',q))}</button></div>`:''}`
 :`<div class="empty"><p>${t('addFirstRecipes')}</p><a class="btn red" href="#recipes">${t('recipes')}</a></div>`}
 </div>
 <div class="paper"><div class="row" style="margin-bottom:12px"><h2>${t('toBuy')} <span class="note" style="letter-spacing:0">${t('left',left)}</span></h2>
 <div class="acts">${nAll?`<button class="btn sm red" id="svopen">${t('saveHist')}</button>`:''}${Object.keys(S.gro.chk).length||ex.some(e=>e.done)?`<button class="btn sm ghost" id="gclr">${t('uncheck')}</button>`:''}${Object.keys(sel).length||ex.length?`<button class="btn sm ghost" id="greset">${t('startOver')}</button>`:''}</div></div>
 ${S.flash?`<p class="msg" style="margin:0 0 10px">${esc(S.flash)} <a href="#history">${t('seeHist')}</a></p>`:''}
 ${S.saveOpen&&nAll?`<div class="savep"><h3>${t('saveTitle')}</h3>
  <div><label for="sv-date">${t('dateBought')}</label><input id="sv-date" type="date" value="${esc(S.svDate||isoToday())}" style="max-width:220px"></div>
  ${nChk&&nChk<nAll?`<div style="display:grid;gap:8px"><label class="chk"><input type="radio" name="svw" value="chk" ${svWhat==='chk'?'checked':''}>${t('onlyChecked',nChk)}</label><label class="chk"><input type="radio" name="svw" value="all" ${svWhat==='all'?'checked':''}>${t('everything',nAll)}</label></div>`:''}
  <label class="chk"><input type="checkbox" id="sv-clear" ${S.svClear===false?'':'checked'}>${t('clearAfter')}</label>
  <div class="acts"><button class="btn red" id="svgo">${t('saveN',svN)}</button><button class="btn ghost" id="svx">${t('cancel')}</button></div></div>`:''}
 <form id="exf" style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;margin-bottom:8px"><div class="acwrap"><input id="ext" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="sug" placeholder="${t('addItemPh')}" aria-label="${t('addItemPh')}"><div id="sug" role="listbox" hidden></div></div><button class="btn">${t('addBtn')}</button></form>
 <div id="grc" hidden class="msg err" style="margin-bottom:10px">${t('clearQ')} <button class="btn sm red" id="grcy">${t('clear')}</button> <button class="btn sm ghost" id="grcn">${t('keep')}</button></div>
 <ul class="glist">${ex.map((e,x)=>`<li class="${e.done?'done':''}"><input type="checkbox" id="ge-${x}" data-ex="${x}" ${e.done?'checked':''}><label for="ge-${x}" style="margin:0;font-weight:500;font-size:16px"><span>${esc(e.t)}</span><small>${t('addedByYou')}</small></label><button class="btn sm ghost" data-exrm="${x}" aria-label="${t('remove')}">×</button></li>`).join('')}
 ${items.map(i=>`<li class="${S.gro.chk[i.key]?'done':''}"><input type="checkbox" id="gi-${hash(i.key)}" data-chk="${esc(i.key)}" ${S.gro.chk[i.key]?'checked':''}><label for="gi-${hash(i.key)}" style="margin:0;font-weight:500;font-size:16px"><span>${esc(i.n)}</span><small>${esc([...i.from].join(', '))}</small></label><span class="q">${i.hasQ?esc(amt(i.q,i.rng?i.q2:null,i.u)):''}</span></li>`).join('')}</ul>
 ${!items.length&&!ex.length?`<p class="note">${t('emptyList')}</p>`:''}
 </div></div></div></section>`}

function histAgg(){const m=new Map();
 for(const tr of S.trips)for(const it of tr.items||[]){const nm=String(it.n||'').trim();if(!nm)continue;const k=nm.toLowerCase();
  const e=m.get(k)||{n:nm,count:0,last:'',tot:{},hist:[]};e.count++;if(tr.date>e.last)e.last=tr.date;
  if(it.q!=null){const u=it.u||'';const x=e.tot[u]||(e.tot[u]={q:0,q2:0,r:false});x.q+=+it.q;x.q2+=+(it.q2??it.q);if(it.q2!=null)x.r=true}
  e.hist.push({date:tr.date,a:amt(it.q??null,it.q2??null,it.u||'')});m.set(k,e)}
 return[...m.values()]}
function vHist(){
 if(!S.user)return gate(t('gateGro'));
 const q=S.hs.trim().toLowerCase();
 const trips=[...S.trips].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.created_at||'').localeCompare(a.created_at||''));
 let body='';
 if(!trips.length)body=`<div class="empty">${emptyArt()}<h3>${t('noTrips')}</h3><p>${t('noTripsHint')}</p><a class="btn red" href="#grocery">${t('goGrocery')}</a></div>`;
 else if(S.hv==='date'){
  const shown=trips.map(tr=>({tr,items:(tr.items||[]).filter(i=>!q||String(i.n).toLowerCase().includes(q)||(tr.dishes||[]).join(' ').toLowerCase().includes(q))})).filter(x=>x.items.length);
  body=shown.length?shown.map(({tr,items})=>`<div class="paper trip"><div class="row" style="margin:0"><div><h3>${esc(fmtDate(tr.date))}</h3><div class="meta"><span>${t('nItems',(tr.items||[]).length)}</span>${(tr.dishes||[]).length?`<span>${esc(tr.dishes.join(', '))}</span>`:''}</div></div><button class="btn sm ghost" data-deltrip="${esc(tr.id)}">${t('del')}</button></div>
  ${S.delTrip===tr.id?`<div class="msg err" style="margin-top:10px">${t('delTripQ')} <button class="btn sm red" id="dtyes">${t('del')}</button> <button class="btn sm ghost" id="dtno">${t('keep')}</button></div>`:''}
  <ul>${items.map(i=>`<li><span>${esc(i.n)}</span><b>${esc(amt(i.q??null,i.q2??null,i.u||''))}</b></li>`).join('')}</ul></div>`).join(''):`<p class="note">${t('noMatch')}</p>`}
 else{let ag=histAgg().filter(e=>!q||e.n.toLowerCase().includes(q));
  ag.sort(S.hsort==='az'?(a,b)=>a.n.localeCompare(b.n):S.hsort==='recent'?(a,b)=>b.last.localeCompare(a.last)||b.count-a.count:(a,b)=>b.count-a.count||b.last.localeCompare(a.last));
  body=ag.length?`<div class="paper">${ag.map(e=>{const tot=Object.entries(e.tot).map(([u,x])=>amt(x.q,x.r?x.q2:null,u)).join(' + ');
   return`<details class="hrow"><summary><span style="font-weight:600;font-size:16px">${esc(e.n)}</span><span class="q">${tot?esc(t('total')+' '+tot):''}</span><small>${esc(t('timesBought',e.count)+' · '+t('lastBought',fmtDate(e.last,true)))}</small></summary>
   <ul class="hing">${e.hist.sort((a,b)=>b.date.localeCompare(a.date)).map(h=>`<li style="display:flex;justify-content:space-between;gap:10px;padding:5px 0;font-size:14px;color:var(--soft)"><span>${esc(fmtDate(h.date))}</span><span>${esc(h.a)}</span></li>`).join('')}</ul></details>`}).join('')}</div>`:`<p class="note">${t('noMatch')}</p>`}
 return`${notice()}<section class="b g"><div class="wrap"><p style="margin:0 0 14px"><a href="#grocery" style="color:var(--soft)">${t('backGro')}</a></p><div class="row"><div><h1>${t('histTitle')}</h1><p class="note" style="margin:8px 0 0">${t('histSub')}</p></div></div>
 ${trips.length?`<div class="ctl"><div class="seg" role="group"><button data-hv="date" class="${S.hv==='date'?'on':''}">${t('byDate')}</button><button data-hv="ing" class="${S.hv==='ing'?'on':''}">${t('byIng')}</button></div>
 <div style="display:flex;gap:8px;flex:1 1 260px;justify-content:flex-end"><div class="search" style="flex:1;max-width:340px">${SRCH}<input id="hsq" type="search" value="${esc(S.hs)}" placeholder="${t('histSearch')}" aria-label="${t('histSearch')}" style="border-color:var(--line);min-height:46px"></div>
 ${S.hv==='ing'?`<select id="hsort" aria-label="${t('sortL')}" style="width:auto"><option value="freq">${t('sFreq')}</option><option value="recent">${t('sRecent')}</option><option value="az">${t('sAz')}</option></select>`:''}</div></div>`:''}
 ${body}</div></section>`}

function vLogin(){
 if(S.user&&S.authMode!=='reset')return vMe();
 const m=S.authMode;
 const msg=S.authMsg?`<p class="msg">${esc(S.authMsg)}</p>`:'',err=S.authErr?`<p class="msg err">${esc(S.authErr)}</p>`:'';
 if(m==='reset')return`<section class="b g"><form class="auth" id="pwf"><h1>${t('newPw')}</h1>${msg}${err}<div><label for="a-pw">${t('password')}</label><input id="a-pw" type="password" minlength="6" required autocomplete="new-password"><p class="hint">${t('pwHint')}</p></div><button class="btn red">${t('setPw')}</button></form></section>`;
 if(m==='forgot')return`<section class="b g"><form class="auth" id="ff"><h1>${t('forgot')}</h1>${msg}${err}<div><label for="a-em">${t('email')}</label><input id="a-em" type="email" required autocomplete="email"></div><button class="btn red">${t('sendReset')}</button><button type="button" class="linkb" data-auth="login" style="font-size:15px">${t('toLogin')}</button></form></section>`;
 const up=m==='signup';
 return`<section class="b g"><form class="auth" id="af"><h1>${up?t('signupTitle'):t('loginTitle')}</h1>${msg}${err}
 <button type="button" class="btn ghost" id="google" style="background:var(--field);border-color:var(--line);gap:10px"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>${t('google')}</button>
 <div class="note" style="display:flex;align-items:center;gap:10px"><span style="flex:1;height:1px;background:var(--line)"></span>${t('orEmail')}<span style="flex:1;height:1px;background:var(--line)"></span></div>
 ${up?`<div><label for="a-name">${t('name')}</label><input id="a-name" required maxlength="40" autocomplete="nickname" placeholder="${t('namePh')}"></div>`:''}
 <div><label for="a-em">${t('email')}</label><input id="a-em" type="email" required autocomplete="email"></div>
 <div><label for="a-pw">${t('password')}</label><input id="a-pw" type="password" required minlength="6" autocomplete="${up?'new-password':'current-password'}">${up?`<p class="hint">${t('pwHint')}</p>`:''}</div>
 <button class="btn red" id="asub">${up?t('doSignup'):t('doLogin')}</button>
 <button type="button" class="linkb" data-auth="${up?'login':'signup'}" style="font-size:15px">${up?t('toLogin'):t('toSignup')}</button>
 ${up?'':`<button type="button" class="linkb" data-auth="forgot" style="font-size:14px;color:var(--soft)">${t('forgot')}</button>`}
 <button type="button" class="linkb" data-lang="toggle" style="font-size:14px;color:var(--soft)">${t('langBtn')}</button>
 </form></section>`}
function vMe(){
 if(!S.user)return vLogin();
 const p=S.me||{};const n=S.recipes.filter(mine).length;
 if(!S.meEdit)return`${notice()}<section class="b g"><div class="auth">
 ${S.authMsg?`<p class="msg">${esc(S.authMsg)}</p>`:''}${S.authErr?`<p class="msg err">${esc(S.authErr)}</p>`:''}
 <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px"><span style="width:88px;height:88px;display:block">${av(S.user.id,'xl')}</span>
 <h1 style="font-size:30px">${esc(cookName(S.user.id))}</h1>
 <p style="margin:0;color:${p.bio?'var(--ink)':'var(--soft)'}">${esc(p.bio||t('noBio'))}</p>
 <div class="note">${esc(S.user.email||'')} · ${t('cookRecipes',n)}</div></div>
 <div class="acts" style="justify-content:center"><button type="button" class="btn red" id="meedit">${t('editProfile')}</button><a class="btn ghost" href="#recipes">${t('myBook')}</a></div>
 <div class="setrow"><span>${t('language')}</span><div class="seg" role="group" aria-label="${t('language')}"><button type="button" data-lang="en" class="${LANG==='en'?'on':''}" aria-pressed="${LANG==='en'}">English</button><button type="button" data-lang="ko" class="${LANG==='ko'?'on':''}" aria-pressed="${LANG==='ko'}">한국어</button></div></div>
 <button type="button" class="btn ghost" id="logout">${t('logout')}</button></div></section>`;
 return`${notice()}<section class="b g"><form class="auth" id="mef"><div class="cook" style="border:0;padding:0">${av(S.user.id)}<div><h1 style="font-size:28px">${t('editProfile')}</h1><div class="note">${esc(S.user.email||'')} · ${t('cookRecipes',n)}</div></div></div>
 ${S.authMsg?`<p class="msg">${esc(S.authMsg)}</p>`:''}${S.authErr?`<p class="msg err">${esc(S.authErr)}</p>`:''}
 <div><label>${t('profilePhoto')}</label><div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><span style="width:88px;height:88px;display:block">${av(S.user.id,'xl')}</span>
 <div style="display:flex;gap:8px;flex-wrap:wrap"><label class="btn sm red" for="m-ph" style="margin:0;cursor:pointer">${avSrc(S.user.id)?t('changePhoto'):t('addProfilePhoto')}</label>${avSrc(S.user.id)?`<button type="button" class="btn sm ghost" id="avrm">${t('removePhoto2')}</button>`:''}</div></div>
 <input id="m-ph" type="file" accept="image/*" hidden><p class="hint" id="avst">${t('photoHintP')}</p></div>
 <div><label for="m-name">${t('yourName')}</label><input id="m-name" type="text" inputmode="text" autocapitalize="sentences" autocorrect="on" spellcheck="true" required maxlength="40" value="${esc(p.display_name||'')}"></div>
 <div><label for="m-bio">${t('bio')}</label><textarea id="m-bio" inputmode="text" autocapitalize="sentences" autocorrect="on" spellcheck="true" maxlength="200" style="min-height:80px" placeholder="${t('bioPh')}">${esc(p.bio||'')}</textarea></div>
 <div class="acts"><button class="btn red">${t('saveProfile')}</button><button type="button" class="btn ghost" id="mecancel">${t('cancel')}</button></div></form></section>`}

/* ================= render & routing ================= */
function route(){const h=decodeURIComponent(location.hash.slice(1))||'home';
 for(const [p,v] of [['r-','recipe'],['edit-','edit'],['u-','cook']])if(h.startsWith(p))return[v,h.slice(p.length)];
 return[['home','recipes','explore','search','grocery','history','add','login','me'].includes(h)?h:'home']}
let lastView='',lastV='';
function renderNav(){
 document.documentElement.lang=LANG;
 document.querySelectorAll('nav [data-k], footer [data-k]').forEach(a=>a.textContent=t(a.dataset.k));document.querySelectorAll('[data-lang="toggle"]').forEach(b=>b.textContent=t('langBtn'));$('#menubtn').setAttribute('aria-label',t('menu'));$('#menuclose').setAttribute('aria-label',t('closeMenu'));
 $('#acct').innerHTML=S.user?`<a class="acct av" href="#me" style="background:${avColor(S.user.id)};color:#fff" aria-label="${t('account')}">${avInner(S.user.id)}</a>`:`<a class="acct login" href="#login">${t('login')}</a>`;
 const[v]=route();document.querySelectorAll('nav a[data-v]').forEach(a=>a.classList.toggle('on',a.dataset.v===(v==='recipe'?(S.recipes.some(r=>r.id===route()[1]&&inBook(r))?'recipes':'explore'):v==='cook'||v==='search'?'explore':v==='edit'?'recipes':v)));}
function render(keepScroll){
 renderNav();
 if(!API){app.innerHTML=`<section class="b g"><div class="wrap empty">${emptyArt()}<h3>${t('notConfigured')}</h3></div></section>`;return}
 const[v,id]=route();
 const ae=document.activeElement,focused=ae&&ae.id,sel=focused&&ae.selectionStart,extV=$('#ext')?$('#ext').value:'';
 const keepAuth=['a-em','a-name'].map(k=>[k,$('#'+k)&&$('#'+k).value]);
 if((v==='recipes'||v==='explore')&&lastV&&lastV!==v&&lastV!=='recipe'){S.q='';S.type='All';S.cat='All'}
 app.innerHTML=v==='home'?vHome():v==='recipes'?vList('book'):v==='explore'?vList('explore'):v==='search'?vSearch():v==='recipe'?vRecipe(id):v==='cook'?vCook(id):v==='grocery'?vGro():v==='history'?vHist():v==='login'?vLogin():v==='me'?vMe():v==='add'?vForm(null):vForm(id);
 if(v==='history'&&$('#hsort'))$('#hsort').value=S.hsort;
 for(const[k,val]of keepAuth)if(val&&$('#'+k))$('#'+k).value=val;
 const key=v+(id||'');if(key!==lastView&&!keepScroll)window.scrollTo(0,0);lastView=key;lastV=v;
 if(extV&&$('#ext'))$('#ext').value=extV;
 if(focused){const el=document.getElementById(focused);if(el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA')){el.focus();try{el.setSelectionRange(sel,sel)}catch(e){}}}
 if(focused==='ext'&&$('#ext'))showSug();}
addEventListener('hashchange',()=>{const[v]=route();if(v!=='add'&&v!=='edit')S.draft=null;if(v!=='recipe')S.scale=1;if(v!=='grocery'){S.flash='';S.saveOpen=false}if(v!=='login'&&v!=='me'){S.authMsg='';S.authErr=''}if(v!=='me')S.meEdit=false;S.delTrip=null;render()});
/* hamburger menu (phones / narrow windows) */
function setMenu(open){document.body.classList.toggle('menu-open',open);$('#scrim').hidden=!open;$('#menubtn').setAttribute('aria-expanded',String(open));
 if(open){const a=document.querySelector('#navmenu a');if(a)a.focus()}else if(document.activeElement&&document.activeElement.closest('#navmenu'))$('#menubtn').focus()}
$('#menubtn').addEventListener('click',()=>setMenu(!document.body.classList.contains('menu-open')));
$('#menuclose').addEventListener('click',()=>setMenu(false));
$('#scrim').addEventListener('click',()=>setMenu(false));
$('#navmenu').addEventListener('click',e=>{if(e.target.closest('a'))setMenu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('menu-open'))setMenu(false)});
function setLang(l){readForm();if(S.draft)S.draft.category=catKey(S.draft.category);LANG=l==='ko'?'ko':'en';if(S.draft)S.draft.category=catName(S.draft.category);try{localStorage.setItem('brucipe-lang',LANG)}catch(e){}render(true)}
document.addEventListener('click',e=>{const km=document.getElementById('kmenu');if(km&&!km.hidden&&!e.target.closest('.kebab')){km.hidden=true;$('#kebab').setAttribute('aria-expanded','false')}});
document.addEventListener('keydown',e=>{const km=document.getElementById('kmenu');if(e.key==='Escape'&&km&&!km.hidden){km.hidden=true;$('#kebab').focus()}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-lang]');if(b){e.preventDefault();setLang(b.dataset.lang==='toggle'?(LANG==='en'?'ko':'en'):b.dataset.lang)}});

/* ================= loading ================= */
async function loadPublic(){
 const[rs,ps,pin]=await Promise.all([API.recipes(),API.profiles(),API.spotlight().catch(()=>({}))]);
 S.recipes=rs;S.profiles=Object.fromEntries(ps.map(p=>[p.id,p]));S.pin=pin||{};}
async function loadMine(){
 if(!S.user){S.favs=new Set();S.trips=[];S.gro={sel:{},chk:{},extra:[]};S.me=null;return}
 const[f,g,tr]=await Promise.all([API.favorites(),API.grocery(),API.trips()]);
 S.favs=new Set(f);S.trips=tr;S.me=S.profiles[S.user.id]||null;
 if(g)S.gro={sel:{...(g.sel||{})},chk:{...(g.chk||{})},extra:(g.extra||[]).map(x=>({t:String(x.t||''),done:!!x.done}))};}
async function reload(){try{await loadPublic();await loadMine();S.err=''}catch(e){S.err=t('errLoad')}S.loaded=true;const[v]=route();if((v==='add'||v==='edit')&&S.draft)return;render(true)}

/* ================= recipe form ================= */
function readForm(){const d=S.draft;if(!d||!$('#rf'))return;
 d.title=$('#f-title').value;d.category=$('#f-cat').value;d.time=$('#f-time').value;d.servings=$('#f-serv').value;d.ing=$('#f-ing').value;d.steps=$('#f-steps').value;d.notes=$('#f-notes').value;
 const u=$('#imurl');if(u&&u.value)d.source=u.value;
 const ls=[...document.querySelectorAll('.reflink')];if(ls.length)d.links=ls.map(x=>x.value)}
function fillFrom(o){const d=S.draft;readForm();
 if(o.title)d.title=String(o.title).slice(0,120);if(o.category)d.category=catName(catKey(String(o.category)));if(TYPES.includes(o.type))d.type=o.type;
 if(o.level)d.level=Math.min(3,Math.max(1,Math.round(+o.level)||1));
 if(o.time)d.time=String(parseInt(o.time)||'');if(o.servings)d.servings=String(parseFloat(o.servings)||'');
 if(Array.isArray(o.ingredients)&&o.ingredients.length)d.ing=o.ingredients.map(String).join('\n');
 if(Array.isArray(o.steps)&&o.steps.length)d.steps=o.steps.map(String).join('\n');
 if(o.notes&&!d.notes)d.notes=String(o.notes);if(o.photo&&d.photos.length<12)d.photos.push(o.photo);if(o.source){d.source=o.source;if(!d.links.includes(o.source)){const k=d.links.findIndex(x=>!x.trim());if(k>=0)d.links[k]=o.source;else d.links.unshift(o.source)}}render(true)}
async function importIt(kind){
 const show=(x,err)=>{const st=$('#imst');if(!st)return;st.hidden=false;st.textContent=x;st.className='msg'+(err?' err':'')};
 if(kind==='text'){const x=$('#imtxt').value.trim();if(x.length<20)return show(t('needText'),1);const o=parseRecipeText(x);if(!o.ingredients.length)return show(t('textFail'),1);fillFrom(o);show(t('filled'));return}
 const u=$('#imurl').value.trim();if(!/^https?:\/\//.test(u))return show(t('needUrl'),1);
 S.draft.source=u;$('#imgo').disabled=true;show(t('looking'));
 try{const o=await API.importUrl(u);fillFrom(o);show(t('filled'))}
 catch(e){const I=t('imp');show(I[e&&e.code]||I.failed,1)}
 const b=$('#imgo');if(b)b.disabled=false}
async function shrink(file){const img=await createImageBitmap(file).catch(()=>null);if(!img)return file;
 const m=1600,s=Math.min(1,m/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);
 c.getContext('2d').drawImage(img,0,0,c.width,c.height);return await new Promise(r=>c.toBlob(b=>r(b||file),'image/jpeg',.85))}
async function addPhotos(files){readForm();
 for(const f of files){if(!f.type.startsWith('image/')||S.draft.photos.length>=12)continue;const st=$('#phst');if(st)st.textContent=t('uploading',f.name);
  try{const b=await shrink(f);S.draft.photos.push(await API.uploadPhoto(b));render(true)}catch(e){const s=$('#phst');if(s)s.textContent=t('uploadFail')}}
 const s=$('#phst');if(s)s.textContent=t('photoHint')}
async function saveRecipe(e){e.preventDefault();readForm();const d=S.draft,st=$('#fst');
 if(!d.title.trim()){st.hidden=false;st.textContent=t('errTitle');return}
 const rec={title:d.title.trim().slice(0,120),type:TYPES.includes(d.type)?d.type:'',category:(catKey(d.category)||'Other').slice(0,40),level:+d.level||1,
  time_min:d.time?Math.max(0,parseInt(d.time)):null,servings:d.servings?Math.max(0,+d.servings):null,
  ingredients:d.ing.split('\n').map(parseIng).filter(Boolean).map(i=>({q:i.q,q2:i.q2,u:i.u,n:i.n,t:i.t})),
  steps:d.steps.split('\n').map(s=>s.trim()).filter(Boolean),notes:d.notes.trim().slice(0,4000),photos:d.photos.slice(0,12),is_public:!!d.pub};
 const links=[...new Set((d.links||[]).map(x=>x.trim()).filter(x=>/^https?:\/\/[^\s]+$/.test(x)))].slice(0,10);
 rec.links=links;rec.source=(links.find(x=>/^https:\/\//.test(x))||(/^https:\/\//.test(d.source||'')?d.source.trim():'')).slice(0,500);
 $('#save').disabled=true;
 try{let id;try{id=await API.saveRecipe(rec,d._for==='new'?null:d._for)}catch(e1){if(!/links/.test((e1&&e1.message)||''))throw e1;delete rec.links;id=await API.saveRecipe(rec,d._for==='new'?null:d._for);S.err=t('linksSchema')}
  S.draft=null;await reload();location.hash='r-'+id}
 catch(err){$('#save').disabled=false;st.hidden=false;st.textContent=t('errSave',err&&err.message)}}

/* ================= profile photo ================= */
async function squareJpeg(file,size=480){const img=await createImageBitmap(file);const s=Math.min(img.width,img.height);
 const c=document.createElement('canvas');c.width=c.height=Math.min(size,s);
 c.getContext('2d').drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,c.width,c.height);
 return await new Promise(r=>c.toBlob(r,'image/jpeg',.88))}
async function setAvatar(file){
 const st=$('#avst');S.authErr='';S.authMsg='';
 const old=S.profiles[S.user.id]&&S.profiles[S.user.id].avatar;
 try{let path='';
  if(file){if(st)st.textContent=t('photoUploading');path=await API.uploadPhoto(await squareJpeg(file))}
  await API.updateProfile({avatar:path});
  if(old&&!/^https:/.test(old))API.removePhotos([old]).catch(()=>{});
  await reload();S.authMsg=t('profileSaved')}
 catch(e){S.authErr=/avatar/.test((e&&e.message)||'')?t('needSchema'):t('authErr',e&&e.message)}
 render(true)}

/* ================= grocery ================= */
let gTimer=0;
function saveGro(){if(!S.user)return;clearTimeout(gTimer);gTimer=setTimeout(async()=>{try{await API.saveGrocery({sel:S.gro.sel,chk:S.gro.chk,extra:S.gro.extra})}catch(e){S.err=t('errGro');render(true)}},500)}
function addExtra(v){v=v.trim();if(!v)return;S.gro.extra.unshift({t:v.slice(0,80),done:false});saveGro()}
const COMMON=[['milk','우유'],['eggs','달걀'],['butter','버터'],['bread','빵'],['rice','쌀'],['onion','양파'],['green onion','대파'],['garlic','마늘'],['ginger','생강'],['potato','감자'],['sweet potato','고구마'],['carrot','당근'],['cabbage','양배추'],['napa cabbage','배추'],['radish','무'],['cucumber','오이'],['zucchini','애호박'],['tomato','토마토'],['lettuce','상추'],['spinach','시금치'],['bean sprouts','콩나물'],['mung bean sprouts','숙주'],['perilla leaves','깻잎'],['chili pepper','고추'],['mushrooms','버섯'],['tofu','두부'],['kimchi','김치'],['chicken','닭고기'],['pork belly','삼겹살'],['pork','돼지고기'],['beef','소고기'],['ground beef','소고기 다짐육'],['salmon','연어'],['shrimp','새우'],['fish cake','어묵'],['ham','햄'],['bacon','베이컨'],['cheese','치즈'],['yogurt','요거트'],['heavy cream','생크림'],['apple','사과'],['banana','바나나'],['lemon','레몬'],['strawberries','딸기'],['soy sauce','간장'],['gochujang','고추장'],['doenjang','된장'],['gochugaru','고춧가루'],['sesame oil','참기름'],['sesame seeds','깨'],['sugar','설탕'],['salt','소금'],['black pepper','후추'],['vinegar','식초'],['cooking oil','식용유'],['olive oil','올리브유'],['flour','밀가루'],['pasta','파스타'],['ramen','라면'],['udon noodles','우동면'],['glass noodles','당면'],['seaweed (gim)','김'],['dried anchovies','멸치'],['mayonnaise','마요네즈'],['ketchup','케첩'],['coffee','커피'],['bottled water','생수'],['juice','주스'],['paper towels','키친타월'],['dish soap','주방세제'],['toilet paper','휴지'],['plastic wrap','랩'],['aluminum foil','쿠킹호일'],['trash bags','쓰레기봉투']];
let sugList=[],sugAct=-1;
function sugBuild(q){q=q.trim().toLowerCase();const seen=new Set((S.gro.extra||[]).map(e=>e.t.toLowerCase()));const out=[];
 const ok=(...xs)=>!q||xs.some(x=>x&&x.toLowerCase().includes(q));
 const push=(g,label,sub,cap)=>{const k=label.toLowerCase();if(seen.has(k))return;if(out.filter(o=>o.g===g).length>=cap)return;seen.add(k);out.push({g,label,sub})};
 const freq=new Map();for(const tr of S.trips)for(const it of tr.items||[]){const n=String(it.n||'').trim();if(!n)continue;const k=n.toLowerCase();const e=freq.get(k)||{n,c:0,last:''};e.c++;if((tr.date||'')>e.last)e.last=tr.date||'';freq.set(k,e)}
 [...freq.values()].sort((a,b)=>b.c-a.c||b.last.localeCompare(a.last)).forEach(e=>{if(ok(e.n))push('b',e.n,t('sugTimes',e.c),q?4:6)});
 if(q){const ing=new Map();for(const r of S.recipes)for(const i of ingsOf(r)){const n=i.n.replace(/,.*$/,'').trim();if(n&&!ing.has(n.toLowerCase()))ing.set(n.toLowerCase(),{n,from:r.title})}
  [...ing.values()].forEach(e=>{if(ok(e.n))push('r',e.n,e.from,4)});
  COMMON.forEach(([en,ko])=>{if(ok(en,ko)){const a=LANG==='ko'?ko:en,b=LANG==='ko'?en:ko;push('c',a,b,5)}});
  if(!out.some(o=>o.label.toLowerCase()===q))out.unshift({g:'add',label:$('#ext').value.trim(),sub:''})}
 return out}
function showSug(){const box=$('#sug'),inp=$('#ext');if(!box||!inp)return;sugList=sugBuild(inp.value);sugAct=-1;
 if(!sugList.length){box.hidden=true;inp.setAttribute('aria-expanded','false');return}
 const G={b:t('sugBought'),r:t('sugRecipes'),c:t('sugCommon')};let h='',last='';
 sugList.forEach((o,i)=>{if(o.g!=='add'&&o.g!==last){h+=`<div class="sg">${G[o.g]}</div>`;last=o.g}
  h+=`<button type="button" class="so${o.g==='add'?' add':''}" role="option" id="so-${i}" data-so="${i}"><span>${esc(o.g==='add'?t('sugAdd',o.label):o.label)}</span>${o.sub?`<small>${esc(o.sub)}</small>`:''}</button>`});
 box.innerHTML=h;box.hidden=false;inp.setAttribute('aria-expanded','true')}
function hideSug(){const box=$('#sug');if(box)box.hidden=true;const inp=$('#ext');if(inp)inp.setAttribute('aria-expanded','false');sugAct=-1}
function pickSug(i){const o=sugList[i];if(!o)return;addExtra(o.label);render(true);const inp=$('#ext');if(inp){inp.value='';inp.focus();showSug()}}
function moveSug(d){if(!sugList.length)return;sugAct=(sugAct+d+sugList.length)%sugList.length;document.querySelectorAll('#sug .so').forEach((b,i)=>b.classList.toggle('act',i===sugAct));const a=$('#so-'+sugAct);if(a){a.scrollIntoView({block:'nearest'});$('#ext').setAttribute('aria-activedescendant','so-'+sugAct)}}
async function saveTrip(b){
 const items=groItems(),ex=S.gro.extra||[];const nChk=items.filter(i=>S.gro.chk[i.key]).length+ex.filter(e=>e.done).length;
 const only=(S.svWhat||(nChk?'chk':'all'))==='chk'&&nChk>0;
 const list=[...items.filter(i=>!only||S.gro.chk[i.key]).map(i=>{const o={n:i.n,from:[...i.from]};if(i.hasQ){o.q=Math.round(i.q*1000)/1000;o.u=i.u;if(i.rng)o.q2=Math.round(i.q2*1000)/1000}return o}),...ex.filter(e=>!only||e.done).map(e=>({n:e.t}))];
 if(!list.length)return;
 const dishes=Object.entries(S.gro.sel).map(([id,k])=>{const r=S.recipes.find(x=>x.id===id);return r?r.title+(k!==1?' ×'+fmtQ(k):''):null}).filter(Boolean);
 b.disabled=true;
 try{await API.addTrip({date:($('#sv-date')&&$('#sv-date').value)||isoToday(),dishes,items:list});S.trips=await API.trips();
  S.flash=t('savedN',list.length);S.saveOpen=false;S.svWhat=null;S.svDate='';
  if(S.svClear!==false){S.gro={sel:{},chk:{},extra:[]};saveGro()}render(true)}
 catch(e){b.disabled=false;S.err=t('errSave',e&&e.message);render(true)}}

/* ================= events ================= */
app.addEventListener('input',e=>{const x=e.target;
 if(x.id==='lq'){S.q=x.value;render(true)}if(x.id==='gq'){S.gq=x.value;render(true)}if(x.id==='hsq'){S.hs=x.value;render(true)}if(x.id==='ext')showSug()});
app.addEventListener('change',e=>{const x=e.target;
 if(x.id==='sort'){S.sort=x.value;render(true)}if(x.id==='ftype'){S.type=x.value;S.cat='All';render(true)}if(x.id==='fcat'){S.cat=x.value;render(true)}if(x.id==='hsort'){S.hsort=x.value;render(true)}
 if(x.id==='sv-date')S.svDate=x.value;if(x.name==='svw'){S.svWhat=x.value;render(true)}if(x.id==='sv-clear')S.svClear=x.checked;
 if(x.id==='f-ph'&&x.files.length){addPhotos([...x.files]);x.value=''}
 if(x.id==='m-ph'&&x.files.length){setAvatar(x.files[0]);x.value=''}
 if(x.dataset.sel){const id=x.dataset.sel;if(x.checked)S.gro.sel[id]=1;else delete S.gro.sel[id];if(x.checked&&S.gq)S.gq='';render(true);saveGro()}
 if(x.dataset.chk!=null){const k=x.dataset.chk;if(x.checked)S.gro.chk[k]=true;else delete S.gro.chk[k];render(true);saveGro()}
 if(x.dataset.ex!=null){S.gro.extra[+x.dataset.ex].done=x.checked;render(true);saveGro()}});
app.addEventListener('submit',async e=>{const x=e.target;
 if(x.id==='hs'||x.id==='ss'){e.preventDefault();S.q=(x.id==='hs'?$('#hq'):$('#sq')).value;if(location.hash==='#search')render();else location.hash='search'}
 if(x.id==='rf')saveRecipe(e);
 if(x.id==='exf'){e.preventDefault();if(sugAct>=0){pickSug(sugAct);return}addExtra($('#ext').value);render(true);$('#ext').value='';$('#ext').focus()}
 if(x.id==='af'){e.preventDefault();S.authErr='';S.authMsg='';const em=$('#a-em').value.trim(),pw=$('#a-pw').value;$('#asub').disabled=true;
  try{if(S.authMode==='signup'){const r=await API.signUp(em,pw,$('#a-name').value.trim());if(r.needsConfirm){S.authMode='login';S.authMsg=t('confirmSent')}}
   else await API.signIn(em,pw)}catch(err){S.authErr=t('authErr',err&&err.message)}render(true)}
 if(x.id==='ff'){e.preventDefault();S.authErr='';try{await API.resetPassword($('#a-em').value.trim());S.authMsg=t('resetSent')}catch(err){S.authErr=t('authErr',err&&err.message)}render(true)}
 if(x.id==='pwf'){e.preventDefault();S.authErr='';try{await API.updatePassword($('#a-pw').value);S.authMode='login';S.authMsg=t('pwSaved');location.hash='me'}catch(err){S.authErr=t('authErr',err&&err.message)}render(true)}
 if(x.id==='mef'){e.preventDefault();S.authErr='';S.authMsg='';try{await API.updateProfile({display_name:$('#m-name').value.trim().slice(0,40)||'Cook',bio:$('#m-bio').value.trim().slice(0,200)});await reload();S.meEdit=false;S.authMsg=t('profileSaved')}catch(err){S.authErr=t('authErr',err&&err.message)}render(true)}});
app.addEventListener('keydown',e=>{
 if(e.target.id==='ext'){if(e.key==='ArrowDown'){e.preventDefault();if($('#sug').hidden)showSug();moveSug(1)}else if(e.key==='ArrowUp'){e.preventDefault();moveSug(-1)}else if(e.key==='Escape')hideSug()}
 if(e.target.id==='gq'&&e.key==='Enter'){e.preventDefault();const b=$('#gqadd');if(b&&!document.querySelector('.pickl li'))b.click()}
 if(e.target.closest&&e.target.closest('#gal')&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){const g=$('#gal');g.scrollBy({left:g.clientWidth*(e.key==='ArrowRight'?1:-1),behavior:'smooth'})}});
app.addEventListener('focusin',e=>{if(e.target.id==='ext')showSug()});
app.addEventListener('focusout',e=>{if(e.target.id==='ext')setTimeout(()=>{if(document.activeElement&&document.activeElement.id!=='ext')hideSug()},150);if(e.target.closest&&e.target.closest('#rf'))readForm()});
app.addEventListener('mousedown',e=>{if(e.target.closest('#sug'))e.preventDefault()});
app.addEventListener('click',async e=>{
 const cl=e.target.closest('[data-catlink]');if(cl){S.cat=cl.dataset.catlink;S.type='All';S.q='';S.scope='all'}
 const tl=e.target.closest('[data-tylink]');if(tl){S.type=tl.dataset.tylink;S.cat='All';S.q='';S.scope='all'}
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.so!=null){pickSug(+b.dataset.so);return}
 if(b.dataset.auth){S.authMode=b.dataset.auth;S.authMsg='';S.authErr='';const[v]=route();if(v!=='login'){S.after=location.hash;location.hash='login'}else render(true);return}
 if(b.id==='google'){b.disabled=true;S.authErr='';try{try{sessionStorage.setItem('brucipe-after',S.after||'')}catch(x){}await API.signInGoogle()}catch(err){b.disabled=false;S.authErr=t('authErr',err&&err.message);render(true)}return}
 if(b.id==='share'){const id=route()[1],r=S.recipes.find(x=>x.id===id);const url=location.origin+location.pathname+'#r-'+id;const lab=b.querySelector('span');
  try{if(navigator.share&&matchMedia('(pointer:coarse)').matches){await navigator.share({title:r?r.title:'Two Bowls',url});return}}catch(err){if(err&&err.name==='AbortError')return}
  try{await navigator.clipboard.writeText(url);lab.textContent=t('copied');setTimeout(()=>{if(lab.isConnected)lab.textContent=t('share')},2000)}catch(err){S.err=t('shareFail')+' '+url;render(true)}return}
 if(b.id==='shuf'){S.shuffle++;render(true)}
 if(b.dataset.scope){S.scope=b.dataset.scope;render(true)}
 if(b.dataset.view){VIEW=b.dataset.view;try{localStorage.setItem('brucipe-view',VIEW)}catch(x){}render(true)}
 if(b.dataset.chip){S.cat=b.dataset.chip;render(true)}
 if(b.dataset.tchip){S.type=b.dataset.tchip;S.cat='All';render(true)}
 if(b.dataset.ty){readForm();S.draft.type=b.dataset.ty;render(true)}
 if(b.dataset.pub){readForm();S.draft.pub=b.dataset.pub==='1';render(true)}
 if(b.dataset.k){S.scale=+b.dataset.k;render(true)}
 if(b.dataset.g){const g=$('#gal');g.scrollBy({left:g.clientWidth*+b.dataset.g,behavior:'smooth'})}
 if(b.id==='togg'){if(!S.user){S.after=location.hash;S.authMode='login';location.hash='login';return}const id=route()[1];if(S.gro.sel[id])delete S.gro.sel[id];else S.gro.sel[id]=1;render(true);saveGro()}
 if(b.id==='fav'){if(!S.user){S.after=location.hash;S.authMode='login';location.hash='login';return}const id=route()[1],on=!S.favs.has(id);on?S.favs.add(id):S.favs.delete(id);render(true);try{await API.setFavorite(id,on)}catch(err){on?S.favs.delete(id):S.favs.add(id);render(true)}}
 if(b.id==='pin'){const id=route()[1];const v=S.pin&&S.pin.recipe_id===id?{}:{recipe_id:id};b.disabled=true;try{await API.setSpotlight(v);S.pin=v}catch(err){S.err=t('errSave',err&&err.message)}render(true)}
 if(b.id==='kebab'){const m=$('#kmenu');m.hidden=!m.hidden;b.setAttribute('aria-expanded',String(!m.hidden));return}
 if(b.id==='del'){$('#kmenu').hidden=true;$('#delc').hidden=false;$('#delc').scrollIntoView({block:'nearest'})}if(b.id==='deln')$('#delc').hidden=true;
 if(b.id==='dely'){const id=route()[1],r=S.recipes.find(x=>x.id===id);b.disabled=true;try{await API.deleteRecipe(id,r&&r.photos);if(S.gro.sel[id]){delete S.gro.sel[id];saveGro()}await reload();location.hash='recipes'}catch(err){b.disabled=false;S.err=t('errDel');render(true)}}
 if(b.dataset.l){readForm();S.draft.level=+b.dataset.l;render(true)}
 if(b.dataset.rm!=null){readForm();S.draft.photos.splice(+b.dataset.rm,1);render(true)}
 if(b.id==='imgo')importIt('url');if(b.id==='imtgo')importIt('text');
 if(b.id==='gqadd'){addExtra(S.gq);S.gq='';render(true)}
 if(b.dataset.m){const id=b.dataset.m;const v=S.gro.sel[id]||1,d=+b.dataset.d,st=(v<1||(v===1&&d<0))?.5:1;S.gro.sel[id]=Math.max(.5,Math.min(10,v+d*st));render(true);saveGro()}
 if(b.dataset.exrm!=null){S.gro.extra.splice(+b.dataset.exrm,1);render(true);saveGro()}
 if(b.id==='gclr'){S.gro.chk={};S.gro.extra.forEach(x=>x.done=false);render(true);saveGro()}
 if(b.id==='greset')$('#grc').hidden=false;if(b.id==='grcn')$('#grc').hidden=true;
 if(b.id==='grcy'){S.gro={sel:{},chk:{},extra:[]};render(true);saveGro()}
 if(b.id==='svopen'){S.saveOpen=!S.saveOpen;S.flash='';S.svWhat=null;render(true)}if(b.id==='svx'){S.saveOpen=false;render(true)}if(b.id==='svgo')saveTrip(b);
 if(b.dataset.hv){S.hv=b.dataset.hv;render(true)}if(b.dataset.deltrip){S.delTrip=b.dataset.deltrip;render(true)}if(b.id==='dtno'){S.delTrip=null;render(true)}
 if(b.id==='dtyes'){const id=S.delTrip;S.delTrip=null;try{await API.deleteTrip(id);S.trips=S.trips.filter(x=>x.id!==id)}catch(err){S.err=t('errDel')}render(true)}
 if(b.id==='avrm'){setAvatar(null);return}
 if(b.id==='meedit'){S.meEdit=true;S.authMsg='';S.authErr='';render(true);return}
 if(b.id==='mecancel'){S.meEdit=false;S.authErr='';render(true);return}
 if(b.id==='addlink'){readForm();if(S.draft.links.length<10)S.draft.links.push('');render(true);const ins=document.querySelectorAll('.reflink');if(ins.length)ins[ins.length-1].focus();return}
 if(b.dataset.rmlink!=null){readForm();S.draft.links.splice(+b.dataset.rmlink,1);if(!S.draft.links.length)S.draft.links.push('');render(true);return}
 if(b.id==='logout'){await API.signOut();location.hash='home'}});

/* ================= boot ================= */
render();
if(API)(async()=>{
 try{const a=sessionStorage.getItem('brucipe-after');if(a){S.after=a;sessionStorage.removeItem('brucipe-after')}}catch(x){}
 S.user=await API.session();
 if(S.user&&S.after){const to=S.after;S.after='';location.hash=to.replace(/^#/,'')||'home'}
 if(/type=recovery/.test(location.hash)){S.authMode='reset';location.hash='login'}
 API.onAuth(async(ev,user)=>{
  if(ev==='PASSWORD_RECOVERY'){S.user=user;S.authMode='reset';location.hash='login';render(true);return}
  const changed=(user&&user.id)!==(S.user&&S.user.id);S.user=user;
  if(changed){await reload();const[v]=route();if(user&&v==='login'){const to=S.after||'#home';S.after='';S.authMode='login';location.hash=to.replace(/^#/,'')||'home'}}});
 await reload();
})();
}
