// Palace Escape shares one mission and one script for both language links.
globalThis.PalaceLanguage = (() => {
  const myanmar = new URLSearchParams(location.search).get('lang') === 'my';
  const strings = {
    "Prologue": "စကားဦး",
    "Bagan, 1030 CE": "ပုဂံ၊ ခရစ်နှစ် ၁၀၃၀",
    "Prince Min Saw": "မင်းစောမင်းသား",
    "Pone Nar": "ပုဏ္ဏားတော်",
    "Palace Guard": "နန်းစောင့်တပ်သား",
    "Princess Pyin Sa": "ပဉ္စာမင်းသမီး",
    "Pyin Sa": "ပဉ္စာ",
    "A May Mya": "အမေမြ",
    "A May Mya + Prince": "အမေမြနှင့် မောင်ကျန်လေး",
    "Mg Kan": "မောင်ကန်",
    "Loyal Helper": "အမှုထမ်း",
    "Loyal Helper One": "အမှုထမ်း (၁)",
    "Loyal Helper Two": "အမှုထမ်း (၂)",
    "Helper 1": "အမှုထမ်း ၁",
    "Helper 2": "အမှုထမ်း ၂",
    "The reading room": "စာဖတ်ဆောင်",
    "The next morning · The prince’s living room": "နောက်တစ်နေ့နံနက် · မင်းသား၏ ဧည့်ဆောင်",
    "The princess’s chamber": "မင်းသမီး၏ အိပ်ဆောင်",
    "Skip to mission": "ကစားခန်းသို့ ကျော်ရန်",
    "Skip prologue": "စကားဦးကို ကျော်ရန်",
    "Pause": "ခေတ္တရပ်ရန်",
    "Resume": "ဆက်ဖွင့်ရန်",
    "Next": "ရှေ့သို့",
    "Enter courtyard": "ရင်ပြင်သို့ ဝင်ရန်",
    "Play narration": "အသံဖွင့်ရန်",
    "Mute narration": "အသံပိတ်ရန်",
    "Palace Escape story": "နန်းတွင်းမှ လွတ်မြောက်ရေး ဇာတ်လမ်း",
    "Story playback": "ဇာတ်လမ်း ထိန်းချုပ်ရန်",
    "Mission dialogue": "ကစားခန်း စကားပြောခန်း",
    "Rotate your phone": "ဖုန်းကို အလျားလိုက် လှည့်ပါ",
    "Turn your phone sideways to play Dynasty of Heroes: Tactics.": "ကစားရန် ဖုန်းကို အလျားလိုက် လှည့်ပေးပါ။",
    "← Back to game page": "← ဂိမ်းစာမျက်နှာသို့ ပြန်ရန်",
    "Episode 1: The First Escape": "အပိုင်း ၁ · ပထမဆုံး ထွက်ပြေးခြင်း",
    "◆ Reach the carriage in 20 turns.": "◆ အလှည့် ၂၀ အတွင်း မြင်းရထားဆီ ရောက်အောင် သွားပါ။",
    "◆ Protect Pyin Sa, A May Mya + the prince, and Mg Kan.": "◆ ပဉ္စာမင်းသမီး၊ မောင်ကျန်လေးကို ချီထားသော အမေမြနှင့် မောင်ကန်တို့ကို ကာကွယ်ပါ။",
    "◆ Throw stones to lure patrols away.": "◆ ကင်းလှည့်တပ်သားတွေကို ကျောက်ခဲပစ်ပြီး မျှားခေါ်ပါ။",
    "⌛ Turn 1 / 20": "⌛ အလှည့် ၁ / ၂၀",
    "⌛ Turn {0} / 20": "⌛ အလှည့် {0} / ၂၀",
    "✥ Move": "✥ ရွှေ့ရန်",
    "⌛ Wait": "⌛ စောင့်ရန်",
    "◉ Hide": "◉ ပုန်းရန်",
    "🪨 Throw Stone": "🪨 ကျောက်ခဲပစ်ရန်",
    "↻ End Turn": "↻ အလှည့်ပြီးရန်",
    "⟲ Restart": "⟲ ပြန်စရန်",
    "HP: 1 • Move: 5": "အသက် ၁ • ရွှေ့နိုင်မှု ၅",
    "HP: {0} · Move: {1} tiles": "အသက် {0} · {1} ကွက် ရွှေ့နိုင်",
    "Keep the family safe": "မိသားစုကို ကာကွယ်ပါ",
    "Select a character and choose Move.": "ဇာတ်ကောင်တစ်ဦးကို ရွေးပြီး «ရွှေ့ရန်» ကို နှိပ်ပါ။",
    "✦ Carriage Exit ★": "✦ မြင်းရထား ထွက်ပေါက် ★",
    "🔵 Friendly party": "🔵 မိမိအဖွဲ့",
    "🔴 Royal searchers": "🔴 နန်းစောင့်တပ်သားများ",
    "🟦 Reachable tiles": "🟦 ရွှေ့နိုင်သော အကွက်များ",
    "🟥 Guard danger": "🟥 အစောင့် မြင်နိုင်သောနေရာ",
    "THE FIRST ESCAPE": "ပထမဆုံး ထွက်ပြေးခြင်း",
    "Chapter I · Night at the Palace": "အခန်း ၁ · နန်းတွင်းည",
    "ကျောက်စာတိုင် · Bagan": "ကျောက်စာတိုင် · ပုဂံ",
    "By royal decree, soldiers search the palace for newborn princes. Princess Pyin Sa can barely walk. A May Mya holds little Mg Kyan, while little Mg Kan follows the loyal guards through the shadows.": "အမိန့်တော်အရ မွေးကင်းစမင်းသားတွေကို နန်းတွင်းမှာ လိုက်ရှာနေကြပြီ။ ပဉ္စာမင်းသမီးက အနိုင်နိုင် လမ်းလျှောက်နေရတယ်။ အမေမြက မောင်ကျန်လေးကို ချီထားပြီး မောင်ကန်က သစ္စာရှိအမှုထမ်းတွေနောက်က တိတ်တိတ်ကလေး လိုက်လာတယ်။",
    "◆ VICTORY": "◆ အောင်ပွဲ",
    "Guide Princess Pyin Sa, A May Mya carrying little Mg Kyan, and Mg Kan to the carriage exit in 20 turns.": "ပဉ္စာမင်းသမီး၊ မောင်ကျန်လေးကို ချီထားသော အမေမြနှင့် မောင်ကန်တို့ကို အလှည့် ၂၀ အတွင်း မြင်းရထားဆီ ပို့ဆောင်ပါ။",
    "◆ DEFEAT": "◆ ရှုံးနိမ့်မှု",
    "Any protected character is captured, or the turn limit expires. Loyal guards may sacrifice themselves to save the family.": "ကာကွယ်ရမည့်သူ တစ်ဦးဦး အဖမ်းခံရလျှင် သို့မဟုတ် အလှည့်ကုန်သွားလျှင် ရှုံးမည်။ မိသားစုကို ကယ်ဖို့ အမှုထမ်းတွေက ကြားဝင်ကာကွယ်ပေးနိုင်သည်။",
    "◆ STEALTH": "◆ ပုန်းရှောင်ခြင်း",
    "Royal searchers threaten tiles within two steps. Use Hide to stay out of sight for a turn, or throw a stone to draw patrols away.": "နန်းစောင့်တပ်သားတွေက နှစ်ကွက်အတွင်းကို မြင်နိုင်သည်။ ရှောင်ဖို့ တစ်လှည့် ပုန်းနေပါ၊ သို့မဟုတ် ကျောက်ခဲပစ်ပြီး ကင်းလှည့်သူတွေကို မျှားခေါ်ပါ။",
    "◆ CONTROLS": "◆ ကစားနည်း",
    "Select a party member, choose Move, then tap a blue tile. Mg Kan and each escort can move once and throw one stone per turn, in either order. Choose Throw Stone, then a gold marker. End Turn moves the guards.": "အဖွဲ့ဝင်တစ်ဦးကို ရွေးပြီး «ရွှေ့ရန်» နှင့် အပြာကွက်ကို နှိပ်ပါ။ မောင်ကန်နှင့် အမှုထမ်းတစ်ဦးစီက တစ်လှည့်မှာ တစ်ကြိမ်ရွှေ့ပြီး ကျောက်ခဲတစ်လုံး ပစ်နိုင်သည်။ အရင်ပစ်လည်း ရသည်။ ကျောက်ခဲပစ်ဖို့ ရွှေရောင်အမှတ်ကို ရွေးပါ။ အလှည့်ပြီးလျှင် အစောင့်တွေ ရွှေ့လိမ့်မည်။",
    "Begin mission": "စတင်ကစားရန်",
    "Continue": "ဆက်ရန်",
    "Palace Escape": "နန်းတွင်းမှ လွတ်မြောက်ရေး",
    "Play again": "ပြန်ကစားရန်",
    "Game page": "ဂိမ်းစာမျက်နှာ",
    "Select a character or portrait, choose Move, and tap a blue tile. Guide the family to the carriage beneath the moonlit arch.": "ဇာတ်ကောင် သို့မဟုတ် ပုံတူကို ရွေးပြီး «ရွှေ့ရန်» နှင့် အပြာကွက်ကို နှိပ်ပါ။ လရောင်အောက်က မုခ်ပေါက်မှာ စောင့်နေတဲ့ မြင်းရထားဆီ မိသားစုကို ခေါ်သွားပါ။",
    "Choose Move to guide the family to the carriage.": "မိသားစုကို မြင်းရထားဆီ ခေါ်သွားဖို့ «ရွှေ့ရန်» ကို ရွေးပါ။",
    "Reach the carriage in 20 turns with Pyin Sa, A May Mya, the baby and Mg Kan. Choose Move to begin.": "ပဉ္စာမင်းသမီး၊ အမေမြ၊ မောင်ကျန်လေးနှင့် မောင်ကန်တို့ မြင်းရထားဆီ အလှည့် ၂၀ အတွင်း ရောက်ရမည်။ စတင်ဖို့ «ရွှေ့ရန်» ကို နှိပ်ပါ။",
    "Choose a blue tile. Red tiles are within patrol reach.": "အပြာကွက်ကို ရွေးပါ။ အနီကွက်တွေကို ကင်းလှည့်သူတွေ မြင်နိုင်တယ်။",
    "A patrol can see that tile. Choose a blue tile.": "အဲဒီအကွက်ကို အစောင့်မြင်နိုင်တယ်။ အပြာကွက်ကို ရွေးပါ။",
    "Choose an open blue tile.": "လွတ်နေတဲ့ အပြာကွက်ကို ရွေးပါ။",
    "Select a unit that still has an action.": "ဒီအလှည့်မှာ လှုပ်ရှားနိုင်သေးတဲ့ အဖွဲ့ဝင်ကို ရွေးပါ။",
    "Select Mg Kan or a loyal guard to throw a stone.": "ကျောက်ခဲပစ်ဖို့ မောင်ကန် သို့မဟုတ် အမှုထမ်းတစ်ဦးကို ရွေးပါ။",
    "Tap near a gold marker within 4 steps. Nearby guards will investigate the impact for 2 turns.": "လေးကွက်အတွင်းက ရွှေရောင်အမှတ်ကို နှိပ်ပါ။ အနီးက အစောင့်တွေ အသံကြားရာဆီ နှစ်လှည့်ကြာ လာစစ်ဆေးလိမ့်မယ်။",
    "Choose an open gold marker within 4 steps.": "လေးကွက်အတွင်း လွတ်နေတဲ့ ရွှေရောင်အမှတ်ကို ရွေးပါ။",
    "TOK! The stone landed out of earshot.": "ဒေါက်! ကျောက်ခဲကျတဲ့ အသံကို ဘယ်သူမှ မကြားလိုက်ဘူး။",
    "The palace gates close before the family can escape.": "မိသားစု မလွတ်ခင် နန်းတံခါးတွေ ပိတ်သွားပြီ။",
    "The royal family reaches the carriage. The loyal guards hold the gate as the wheels roll into the moonlit night.": "မိသားစုဟာ မြင်းရထားဆီ ရောက်သွားပြီ။ အမှုထမ်းတွေက တံခါးဝမှာ ကာပေးထားတုန်း မြင်းရထားက လရောင်အောက်ကို ထွက်ခွာသွားတယ်။",
    "Mission complete": "လွတ်မြောက်သွားပြီ",
    "Mission failed": "မလွတ်မြောက်ခဲ့ပါ",
    "Captured": "အဖမ်းခံရပြီ",
    "Turn complete": "အလှည့် ပြီးပြီ",
    "Throw Stone available": "ကျောက်ခဲ ပစ်နိုင်သေးသည်",
    "Move available": "ရွှေ့နိုင်သေးသည်",
    "Throw Stone / Hide": "ကျောက်ခဲပစ် / ပုန်း",
    "Protected family": "ကာကွယ်ရမည့် မိသားစုဝင်",
    "Throw Stone / Intercept": "ကျောက်ခဲပစ် / ကြားဝင်ကာကွယ်",
    "Choose an action.": "လုပ်ဆောင်ချက် ရွေးပါ။",
    "{0} selected. Choose an action.": "{0} ကို ရွေးထားသည်။ လုပ်ဆောင်ချက် ရွေးပါ။",
    "{0} reached the carriage!": "{0} မြင်းရထားဆီ ရောက်ပြီ!",
    "{0} moved safely.": "{0} ဘေးကင်းစွာ ရွှေ့ပြီးပြီ။",
    "{0} moved. Throw Stone is available.": "{0} ရွှေ့ပြီးပြီ။ ကျောက်ခဲ ပစ်နိုင်သေးတယ်။",
    "{0} waits for the patrol.": "{0} ကင်းလှည့်သူတွေကို စောင့်နေတယ်။",
    "{0} hides behind the palace shadows this turn.": "{0} ဒီအလှည့်မှာ နန်းတော်ရဲ့ အရိပ်ထဲ ပုန်းနေတယ်။",
    "{0} throws a stone.": "{0} ကျောက်ခဲ ပစ်လိုက်တယ်။",
    "TOK! {0} guard heard the stone.": "ဒေါက်! အစောင့် {0} ယောက် ကြားသွားပြီ။",
    "TOK! {0} guards heard the stone.": "ဒေါက်! အစောင့် {0} ယောက် ကြားသွားပြီ။",
    "{0} intercepts an attack protecting {1}!": "{1} ကို {0} က ကြားဝင် ကာကွယ်ပေးလိုက်တယ်!",
    "{0} was spotted from {1} square.": "{0} ကို {1} ကွက်အကွာကနေ တွေ့သွားတယ်။",
    "{0} was spotted from {1} squares.": "{0} ကို {1} ကွက်အကွာကနေ တွေ့သွားတယ်။",
    "Turn {0}. Guards are still investigating.": "အလှည့် {0}။ အစောင့်တွေ စစ်ဆေးနေဆဲပါ။",
    "Turn {0}. Patrols have moved. Choose your next action.": "အလှည့် {0}။ ကင်းလှည့်သူတွေ ရွှေ့ပြီးပြီ။ နောက်လုပ်ဆောင်ချက်ကို ရွေးပါ။",
    "Bronze water bowl on the reading desk": "စာဖတ်စားပွဲပေါ်က ကြေးရေခွက်",
    "Low reading table with manuscripts and a bundle of spare scrolls": "ပေစာတွေနှင့် အပိုစာလိပ်တွေ တင်ထားသော စာဖတ်စားပွဲပု",
    "Fruit beside the left armrest": "ဘယ်ဘက်လက်တင်ခုံနားက သစ်သီးများ",
    "Jug and cup beside the right armrest": "ညာဘက်လက်တင်ခုံနားက ရေကရားနှင့် ရေခွက်"
  };
  const speech = {
    "On the night little Mg Kyan was born, the earth shook. By morning, Prince Min Saw would send soldiers looking for a child he had never seen.": {"text":"မောင်ကျန်လေး မွေးတဲ့ညမှာ မြေကြီး သိမ့်သိမ့်တုန်သွားတယ်။ မိုးလင်းတော့ မင်းစောမင်းသားက တစ်ခါမှ မမြင်ဖူးတဲ့ ကလေးတစ်ယောက်ကို ရှာဖို့ စစ်သည်တွေကို စေလွှတ်လိုက်တယ်။","clip":"prologue-1","phrases":["မောင်ကျန်လေး မွေးတဲ့ညမှာ"," မြေကြီး သိမ့်သိမ့်တုန်သွားတယ်။"," မိုးလင်းတော့ မင်းစောမင်းသားက"," တစ်ခါမှ မမြင်ဖူးတဲ့ ကလေးတစ်ယောက်ကို ရှာဖို့"," စစ်သည်တွေကို စေလွှတ်လိုက်တယ်။"],"times":[0.0,1.675,3.8,5.825,8.45]},
    "Mg Kan was three years old. He could not know that the little hand around his finger belonged to a future king. To him, little Mg Kyan would grow up to be his little brother.": {"text":"မောင်ကန်က အဲဒီတုန်းက သုံးနှစ်သား။ သူ့လက်ချောင်းကို ဆုပ်ထားတဲ့ လက်ကလေးရဲ့ ပိုင်ရှင်ဟာ တစ်နေ့မှာ ဘုရင်ဖြစ်လာမယ်ဆိုတာ သူဘယ်သိမလဲ။ မောင်ကန်အတွက်တော့ မောင်ကျန်လေးဟာ သူနဲ့အတူ ကြီးပြင်းလာမယ့် ညီလေးပါပဲ။","clip":"prologue-2","phrases":["မောင်ကန်က အဲဒီတုန်းက သုံးနှစ်သား။"," သူ့လက်ချောင်းကို ဆုပ်ထားတဲ့ လက်ကလေးရဲ့ ပိုင်ရှင်ဟာ"," တစ်နေ့မှာ ဘုရင်ဖြစ်လာမယ်ဆိုတာ သူဘယ်သိမလဲ။"," မောင်ကန်အတွက်တော့ မောင်ကျန်လေးဟာ"," သူနဲ့အတူ ကြီးပြင်းလာမယ့် ညီလေးပါပဲ။"],"times":[0.0,2.45,5.025,7.925,9.875]},
    "Long after the palace lamps were lit, Prince Min Saw sat reading.": {"text":"နန်းတော်မှာ ဆီမီးတွေ ထွန်းထားတာ ကြာပြီ။ မင်းစောမင်းသားကတော့ ထိုင်ပြီး စာဖတ်နေတုန်းပဲ။","clip":"reading"},
    "The water trembled in its bowl. Then the whole room shook.": {"text":"ရေခွက်ထဲက ရေပြင်ကလေး လှုပ်သွားတယ်။ ခဏနေတော့ တစ်ခန်းလုံး တုန်ခါလာတယ်။","clip":"quake"},
    "Guard!": {"text":"အစောင့်!","clip":"guard-call"},
    "Your Highness! The earth is shaking! Tiles are falling in the courtyard.": {"text":"အရှင်မင်းသား! ငလျင်လှုပ်နေပါတယ်ဘုရား။ ခြံဝင်းထဲမှာ အမိုးကြွေပြားတွေ ပြုတ်ကျနေပါတယ်။","clip":"guard-report"},
    "People are fleeing into the streets. Please, Your Highness, the open courtyard is safer.": {"text":"လူတွေ လမ်းပေါ်ကို ပြေးထွက်နေကြပါတယ်။ အရှင်မင်းသား၊ ကွင်းပြင်မှာ ပိုလုံခြုံပါတယ်။ ကြွတော်မူပါဘုရား။","clip":"guard-courtyard"},
    "Send help at once. Mobilise the army if necessary. Save as many people as you can.": {"text":"လူတွေကို ချက်ချင်း သွားကူကြ။ လိုအပ်ရင် တပ်ပါခေါ်သွား။ ကယ်နိုင်သမျှ ကယ်ကြ။","clip":"send-help"},
    "A boy was born last night. One day he will sit on Bagan’s throne.": {"text":"မနေ့ညက ယောက်ျားလေးတစ်ယောက် ဖွားမြင်ခဲ့ပါတယ်။ တစ်နေ့မှာ သူဟာ ပုဂံထီးနန်းကို ဆက်ခံရပါလိမ့်မယ်ဘုရား။","clip":"prophecy"},
    "What is his name?": {"text":"ကလေးနာမည် ဘယ်လိုခေါ်သလဲ။","clip":"prince-asks"},
    "I do not know.": {"text":"မသိရသေးပါဘုရား။","clip":"seer-answer"},
    "Find the boys born last night. Begin in the northern quarter. Search the palace too.": {"text":"မနေ့ညက မွေးတဲ့ ယောက်ျားလေးတွေကို ရှာကြ။ မြောက်အရပ်က စရှာ။ နန်းတော်ထဲမှာလည်း ရှာကြ။","clip":"search"},
    "Pyin Sa, listen. They’re knocking on doors. Come with me. I’ll carry the baby.": {"text":"ပဉ္စာ၊ နားထောင်ကြည့်။ သူတို့ တံခါးတွေ လိုက်ခေါက်နေပြီ။ အမေနဲ့ လိုက်ခဲ့။ ကလေးကို အမေချီထားမယ်။","clip":"maya-pleads"},
    "Give me your arm, A May Mya. I can walk.": {"text":"အမေမြ၊ လက်ကလေး တွဲပေးပါ။ သမီး လမ်းလျှောက်နိုင်ပါတယ်။","clip":"princess-arm"},
    "Mg Kan, stay beside me. We’re going together.": {"text":"မောင်ကန်ရေ၊ အဘွားနားမှာပဲ နေနော်။ အားလုံး အတူသွားကြမယ်။","clip":"maya-kan"},
    "Please follow me closely, Princess. The carriage is waiting.": {"text":"မင်းသမီး၊ ကျွန်တော့်နောက်က ထက်ကြပ်လိုက်ခဲ့ပါဘုရား။ မြင်းရထား စောင့်နေပါတယ်။","clip":"follow"},
    "Let’s move quickly.\nWe need to escape before they know we’re leaving.": {"text":"မြန်မြန် သွားကြစို့။\nငါတို့ ထွက်သွားတာ သူတို့မသိခင် လွတ်အောင် ပြေးရမယ်။","clip":"hurry"},
    "Yes, we must.\nMy lady, please follow me.": {"text":"ဟုတ်ပါတယ်။ မြန်မြန် သွားမှဖြစ်မယ်။\nမင်းသမီး၊ ကျွန်တော့်နောက်က လိုက်ခဲ့ပါဘုရား။","clip":"helper-yes"},
    "Let’s go.\nThey should be waiting.\nWe need to be first.": {"text":"သွားကြစို့။\nသူတို့ စောင့်နေကြလောက်ပြီ။\nငါတို့ အရင်ရောက်မှ ဖြစ်မယ်။","clip":"depart"},
    "Yes, Grandma.": {"text":"ဟုတ်ကဲ့၊ အဘွား။","clip":"grandma"},
    "Young man, where are you going?\nPlease come back with us.": {"text":"ကောင်လေး၊ ဘယ်ကို သွားမလို့လဲ။\nတို့နဲ့အတူ ပြန်လိုက်ခဲ့ပါဦး။","clip":"caught-kan"},
    "My lady, where are you going?\nPlease come back with us.": {"text":"သခင်မ၊ ဘယ်ကို ကြွမလို့ပါလဲ။\nကျွန်တော်တို့နဲ့အတူ ပြန်လိုက်ခဲ့ပါဦး။","clip":"caught-lady"}
  };
  function text(key, ...values) {
    const template = myanmar ? (speech[key]?.text ?? strings[key] ?? key) : key;
    return template.replace(/\{(\d+)\}/g, (_, i) => {
      const value = values[i];
      if (!myanmar) return String(value);
      return typeof value === 'number' ? String(value).replace(/[0-9]/g, digit => '၀၁၂၃၄၅၆၇၈၉'[digit]) : (strings[value] ?? value);
    });
  }
  if (myanmar) {
    document.documentElement.lang = 'my';
    document.title = 'နန်းတွင်းမှ လွတ်မြောက်ရေး · Dynasty of Heroes';
    const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (nodes.nextNode()) {
      const node = nodes.currentNode;
      const key = node.data.trim();
      if (strings[key] || speech[key]) node.data = node.data.replace(key, text(key));
    }
    for (const el of document.querySelectorAll('[aria-label]')) {
      el.setAttribute('aria-label', text(el.getAttribute('aria-label')));
    }
  }
  return {myanmar, text, recording: key => myanmar ? speech[key] : undefined, voiceEnabled: true};
})();
