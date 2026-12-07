/* 把兩種呼吸法加入 practice.json（不改動現有三個情境） */
const fs = require('fs');
const P = 'F:/2026-12-05-15-07-05/deploy/site/practice.json';
const j = JSON.parse(fs.readFileSync(P, 'utf8'));

const T = (yue, zho, eng, vie) => ({ yue, zho, eng, vie });

// 現有情境標記為「情境練習」組
j.scenes.forEach(s => { if (!s.group) s.group = 'scene'; });

const violet = {
  id: 'violet',
  group: 'breath',
  icon: '💜',
  loop: false,
  bgmDuck: 0.45,
  title: T('紫羅蘭呼吸法', '紫罗兰呼吸法', 'Violet Flame Breath', 'Hơi thở Lửa Tím'),
  subtitle: T('淨化 · 轉化 · 保護氣場', '净化 · 转化 · 保护气场',
    'Cleanse · transform · protect your field', 'Thanh lọc · chuyển hóa · bảo vệ'),
  safety: null,
  segments: [
    { id: 'v01', after: 3000, text: T(
      '先坐好。搵一個舒服嘅位置，坐直，雙手放喺膝頭，掌心向上。可以閉眼，或者半閉眼望住前面。',
      '先坐好。找一个舒服的位置，坐直，双手放在膝盖上，掌心向上。可以闭眼，或者半闭眼看着前方。',
      'Sit comfortably. Straighten your spine, rest your hands on your knees, palms up. Close your eyes, or keep them half open.',
      'Ngồi thoải mái. Giữ lưng thẳng, đặt hai tay trên đầu gối, lòng bàn tay hướng lên. Nhắm mắt, hoặc mở hé.') },
    { id: 'v02', after: 10000, text: T(
      '做三次深長呼吸。吸氣…慢慢呼。再一次…呼。第三次…呼完之後，等身體自然放鬆。',
      '做三次深长呼吸。吸气……慢慢呼。再一次……呼。第三次……呼完之后，让身体自然放松。',
      'Take three slow, deep breaths. Inhale... and let it go. Again... release. One more... then let the body soften.',
      'Hít thở sâu ba lần. Hít vào... thở ra chậm. Một lần nữa... thở ra. Lần cuối... rồi để cơ thể mềm ra.') },
    { id: 'v03', after: 6000, text: T(
      '而家，觀想自己坐喺大地上面。你嘅身體，俾大地穩穩咁托住，唔會跌落去。',
      '现在，观想自己坐在大地上。你的身体被大地稳稳托住，不会掉下去。',
      'Now picture yourself sitting on the earth. The ground holds you steady, you cannot fall.',
      'Bây giờ, hãy hình dung bạn đang ngồi trên mặt đất. Mặt đất nâng đỡ bạn vững vàng.') },
    { id: 'v04', after: 10000, text: T(
      '觀想一股紫羅蘭色嘅火焰，由海底輪，即係會陰位置，慢慢升起。顏色好似紫水晶咁，安靜、溫柔、唔燙手。',
      '观想一股紫罗兰色的火焰，从海底轮，也就是会阴的位置，慢慢升起。颜色像紫水晶一样，安静、温柔、不烫手。',
      'Picture a violet flame rising slowly from your base chakra, at the perineum. Its colour is like amethyst — calm, gentle, not burning.',
      'Hình dung một ngọn lửa màu tím từ từ dâng lên từ luân xa gốc, nơi hội âm. Màu như thạch anh tím — êm, dịu, không bỏng.') },
    { id: 'v05', after: 10000, text: T(
      '同時，頭頂上方亦有一股紫羅蘭火焰，好似螺旋咁，一圈一圈慢慢降下，落到你嘅頭頂。',
      '同时，头顶上方也有一股紫罗兰火焰，像螺旋一样，一圈一圈慢慢降下，落到你的头顶。',
      'At the same time, another violet flame spirals down from above your head, circle by circle, until it reaches your crown.',
      'Cùng lúc, một ngọn lửa tím khác xoắn ốc từ trên đỉnh đầu, từng vòng một, chậm rãi hạ xuống đỉnh đầu bạn.') },
    { id: 'v06', after: 12000, text: T(
      '兩股火焰，喺心口匯合。紫色嘅光由心口向外擴散，慢慢包住成個身體，好似一個紫色嘅光球。',
      '两股火焰在心口汇合。紫色的光从心口向外扩散，慢慢包住整个身体，像一个紫色的光球。',
      'The two flames meet at your heart. Violet light spreads outward and slowly wraps around your whole body, like a sphere of purple light.',
      'Hai ngọn lửa gặp nhau tại vùng tim. Ánh sáng tím lan ra, dần bao phủ toàn thân, như một quả cầu ánh sáng tím.') },
    { id: 'v07', after: 45000, text: T(
      '跟住呢個節奏呼吸：吸氣四拍，停兩拍，呼氣六拍。每一口氣，觀想紫色火焰更亮，照到身體每一個細胞。',
      '跟着这个节奏呼吸：吸气四拍，停两拍，呼气六拍。每一口气，观想紫色火焰更亮，照到身体每一个细胞。',
      'Breathe in this rhythm: inhale four counts, hold two, exhale six. With every breath the violet flame grows brighter, reaching every cell.',
      'Thở theo nhịp này: hít vào bốn nhịp, giữ hai nhịp, thở ra sáu nhịp. Mỗi hơi thở, ngọn lửa tím sáng hơn, chạm đến từng tế bào.') },
    { id: 'v08', after: 30000, text: T(
      '如果有想清理嘅情緒、疲累、或者某個部位唔舒服，喺心裡面輕輕講出嚟，交俾紫羅蘭火焰轉化。唔需要用力，亦唔需要抓緊。',
      '如果有想清理的情绪、疲累、或者某个部位不舒服，在心里轻轻说出来，交给紫罗兰火焰转化。不需要用力，也不需要抓紧。',
      'If there is an emotion, tiredness, or a place in the body you want to clear, name it quietly inside and hand it to the violet flame. No effort, no gripping.',
      'Nếu có cảm xúc, sự mệt mỏi, hay một vùng cơ thể bạn muốn thanh lọc, hãy nhẹ nhàng gọi tên trong lòng và trao cho ngọn lửa tím. Không cần gắng sức.') },
    { id: 'v09', after: 20000, text: T(
      '繼續呢個節奏，一分鐘左右。吸…停…呼…唔使急，火焰會自己做工。',
      '继续这个节奏，大约一分钟。吸……停……呼……不用急，火焰会自己工作。',
      'Continue for about a minute. Inhale... hold... exhale... No rush, the flame does the work.',
      'Tiếp tục khoảng một phút. Hít... giữ... thở... Không vội, ngọn lửa tự làm việc.') },
    { id: 'v10', after: 5000, text: T(
      '慢慢將紫羅蘭火焰收回心口，再由頭頂散去。雙手搓暖，輕輕放喺面上。',
      '慢慢把紫罗兰火焰收回心口，再从头顶散去。双手搓暖，轻轻放在脸上。',
      'Slowly draw the violet flame back to your heart, then let it dissolve above your head. Rub your palms warm and rest them on your face.',
      'Từ từ thu ngọn lửa tím về tim, rồi để nó tan trên đỉnh đầu. Xoa ấm hai lòng bàn tay và đặt nhẹ lên mặt.') },
    { id: 'v11', after: 3000, text: T(
      '張開眼。感謝自己，感謝今日呢幾分鐘。',
      '张开眼睛。感谢自己，感谢今天这几分钟。',
      'Open your eyes. Thank yourself for these few minutes.',
      'Mở mắt. Cảm ơn chính mình vì vài phút này.') }
  ]
};

const firedragon = {
  id: 'firedragon',
  group: 'breath',
  icon: '🐉',
  loop: false,
  bgmDuck: 0.4,
  title: T('火龍呼吸法', '火龙呼吸法', 'Fire Dragon Breath', 'Hơi thở Rồng Lửa'),
  subtitle: T('暖身 · 提神 · 喚醒丹田火', '暖身 · 提神 · 唤醒丹田火',
    'Warm up · energise · awaken the inner fire', 'Làm ấm · tỉnh táo · đánh thức lửa bên trong'),
  safety: T(
    '⚠️ 高血壓、心臟病、懷孕、癲癇、近期做過手術、發燒期間，唔好做呢個練習。過程中頭暈、胸悶、眼前發黑，即刻停，坐低休息。',
    '⚠️ 高血压、心脏病、怀孕、癫痫、近期做过手术、发烧期间，不要做这个练习。过程中头晕、胸闷、眼前发黑，立刻停止，坐下休息。',
    '⚠️ Do not practise if you have high blood pressure, heart disease, are pregnant, have epilepsy, recent surgery, or a fever. Stop at once if you feel dizzy, tight-chested or your vision darkens.',
    '⚠️ Không tập nếu bạn bị cao huyết áp, bệnh tim, đang mang thai, động kinh, vừa phẫu thuật hoặc đang sốt. Dừng ngay nếu chóng mặt, tức ngực hoặc hoa mắt.'),
  segments: [
    { id: 'f01', after: 3000, text: T(
      '坐直，雙手疊放喺肚臍下面。雙腳踏實，肩膊放鬆。呢個練習最好朝早做，或者需要提神嘅時候做；睡前唔好做。',
      '坐直，双手叠放在肚脐下面。双脚踏实，肩膀放松。这个练习最好早上做，或者需要提神的时候做；睡前不要做。',
      'Sit upright, hands stacked below the navel. Feet grounded, shoulders soft. Best in the morning or when you need energy — not before sleep.',
      'Ngồi thẳng, hai tay chồng dưới rốn. Hai chân vững, vai thả lỏng. Tốt nhất vào buổi sáng hoặc khi cần tỉnh táo — không làm trước khi ngủ.') },
    { id: 'f02', after: 8000, text: T(
      '先做兩次自然嘅深呼吸，等身體靜落嚟。',
      '先做两次自然的深呼吸，让身体静下来。',
      'Take two natural deep breaths and let the body settle.',
      'Hít thở sâu tự nhiên hai lần và để cơ thể lắng xuống.') },
    { id: 'f03', after: 9000, text: T(
      '觀想肚臍下三寸，有一粒細細嘅火種。紅金色，好似一根頭髮咁細，安靜咁燒住。',
      '观想肚脐下三寸，有一粒小小的火种。红金色，像一根头发那么细，安静地燃烧着。',
      'Picture a tiny ember about three fingers below the navel. Red-gold, thin as a hair, burning quietly.',
      'Hình dung một đốm lửa nhỏ dưới rốn khoảng ba ngón tay. Đỏ-vàng, mảnh như sợi tóc, cháy lặng lẽ.') },
    { id: 'f04', after: 10000, text: T(
      '而家開始。用鼻吸氣，大約兩秒，感覺肚皮脹起，想像氧氣餵入火種。然後用鼻短促有力呼氣，大約一秒，肚皮自然收。',
      '现在开始。用鼻子吸气，大约两秒，感觉肚皮鼓起，想像氧气喂进火种。然后用鼻子短促有力地呼气，大约一秒，肚皮自然收回。',
      'Begin. Inhale through the nose for about two seconds, belly expanding — oxygen feeding the ember. Then a short, strong exhale through the nose, about one second, belly falling.',
      'Bắt đầu. Hít vào bằng mũi khoảng hai giây, bụng phồng lên — dưỡng khí nuôi đốm lửa. Rồi thở ra ngắn và mạnh bằng mũi khoảng một giây, bụng xẹp xuống.') },
    { id: 'f05', after: 6000, text: T(
      '好似風箱咁，一吸一呼，節奏穩定。肩膊唔好郁，淨係肚皮同橫膈膜動。',
      '像风箱一样，一吸一呼，节奏稳定。肩膀不要动，只有肚皮和横膈膜在动。',
      'Like a bellows — one in, one out, steady rhythm. Shoulders still; only the belly and diaphragm move.',
      'Như ống bễ — hít vào, thở ra, nhịp đều. Vai yên, chỉ bụng và cơ hoành chuyển động.') },
    { id: 'f06', after: 26000, text: T(
      '二十次。我唔數，你自己跟住節奏。吸…呼…吸…呼…',
      '二十次。我不数，你自己跟着节奏。吸……呼……吸……呼……',
      "Twenty rounds. I won't count — follow your own rhythm. In... out... in... out...",
      'Hai mươi lần. Tôi không đếm — bạn theo nhịp của mình. Hít... thở... hít... thở...') },
    { id: 'f07', after: 9000, text: T(
      '停一停。做三次深長呼吸，感受肚臍嘅暖意。',
      '停一停。做三次深长呼吸，感受肚脐的暖意。',
      'Pause. Take three slow deep breaths and feel the warmth at the navel.',
      'Dừng lại. Hít thở sâu ba lần và cảm nhận hơi ấm nơi rốn.') },
    { id: 'f08', after: 24000, text: T(
      '第二回合，再一次二十次。火焰更亮，暖流由肚臍擴散到手、腳、背脊。',
      '第二回合，再一次二十次。火焰更亮，暖流从肚脐扩散到手、脚、背脊。',
      'Second round — twenty more. The flame brightens, warmth spreads from the navel to hands, feet and spine.',
      'Vòng thứ hai — thêm hai mươi lần. Ngọn lửa sáng hơn, hơi ấm lan từ rốn ra tay, chân và sống lưng.') },
    { id: 'f09', after: 9000, text: T(
      '停。慢慢深呼吸，將火收回丹田。',
      '停。慢慢深呼吸，把火收回丹田。',
      'Stop. Breathe slowly and draw the fire back into your lower belly.',
      'Dừng. Thở chậm và thu ngọn lửa về vùng bụng dưới.') },
    { id: 'f10', after: 5000, text: T(
      '靜坐一分鐘，感受身體嘅溫度同清醒。',
      '静坐一分钟，感受身体的温度和清醒。',
      'Sit quietly for a minute, sensing the warmth and clarity.',
      'Ngồi yên một phút, cảm nhận hơi ấm và sự tỉnh táo.') },
    { id: 'f11', after: 3000, text: T(
      '完成。如果覺得頭暈，下次做少啲次數，或者停一日。身體唔舒服就一定停。',
      '完成。如果觉得头晕，下次减少次数，或者停一天。身体不舒服就一定停。',
      'Done. If you felt dizzy, do fewer rounds next time, or rest a day. Stop at once if you feel unwell.',
      'Xong. Nếu thấy chóng mặt, lần sau làm ít hơn, hoặc nghỉ một ngày. Dừng ngay nếu thấy khó chịu.') }
  ]
};

// 移除舊版（若有）再插入到場景組後面
j.scenes = j.scenes.filter(s => s.id !== 'violet' && s.id !== 'firedragon');
j.scenes.push(violet, firedragon);

j.groupLabels = {
  scene: T('情境練習 · 隨時做', '情境练习 · 随时做', 'Everyday practice', 'Thực hành hằng ngày'),
  breath: T('呼吸法 · 坐住練', '呼吸法 · 坐着练', 'Breathwork · Seated', 'Hơi thở · Ngồi')
};
j.version = 2;
j.generated = '2026-12-07';

fs.writeFileSync(P, JSON.stringify(j, null, 2) + '\n', 'utf8');

const segs = j.scenes.reduce((n, s) => n + s.segments.length, 0);
console.log('scenes', j.scenes.map(s => `${s.id}(${s.group},${s.segments.length})`).join(' '));
console.log('total segments', segs, '| total audio', segs * 4);
