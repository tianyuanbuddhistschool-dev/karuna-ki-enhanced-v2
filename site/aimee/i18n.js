/* WIN神 無上靈氣 — 全頁面四語字典（粵語／普通話／English／Tiếng Việt）
   用法：<span data-i18n="audio.play"></span> → 切語言時自動換文字
        data-i18n-html → 換 HTML；data-i18n-title / data-i18n-aria → 換屬性
        JS 內：KK_i18n.t('key', {n: 12})
*/
(function () {
  'use strict';

  var LANGS = ['yue', 'zho', 'eng', 'vie'];
  var cur = 'yue';

  var D = {
    /* ---------- 頁首 / 導覽 ---------- */
    'nav.pages': { yue: '頁次導覽', zho: '页次导航', eng: 'Page guide', vie: 'Dẫn hướng trang' },
    'nav.brandSub': { yue: 'KARUNA KI · 原裝手冊四語教學系統 · {n} 頁', zho: 'KARUNA KI · 原装手册四语教学系统 · {n} 页', eng: 'KARUNA KI · Original manual, four languages · {n} pages', vie: 'KARUNA KI · Bản gốc 4 ngôn ngữ · {n} trang' },
    'nav.modeBoth': { yue: '原裝＋白話', zho: '原装＋白话', eng: 'Original + Plain', vie: 'Bản gốc + Dễ hiểu' },
    'nav.modeOrig': { yue: '只看原裝', zho: '只看原装', eng: 'Original only', vie: 'Chỉ bản gốc' },
    'nav.modePlain': { yue: '只看白話', zho: '只看白话', eng: 'Plain only', vie: 'Chỉ giải dễ hiểu' },
    'nav.prev': { yue: '← 上一頁', zho: '← 上一页', eng: '← Previous', vie: '← Trang trước' },
    'nav.next': { yue: '下一頁 →', zho: '下一页 →', eng: 'Next →', vie: 'Trang sau →' },
    'nav.pageOf': { yue: '第 {n} / {t} 頁', zho: '第 {n} / {t} 页', eng: 'Page {n} of {t}', vie: 'Trang {n} / {t}' },
    'nav.theme': { yue: '切換深/淺色主題', zho: '切换深/浅色主题', eng: 'Switch dark / light theme', vie: 'Đổi giao diện tối / sáng' },
    'nav.notes': { yue: '教學說明', zho: '教学说明', eng: 'How to use', vie: 'Hướng dẫn sử dụng' },
    'nav.page': { yue: '第 {n} 頁', zho: '第 {n} 页', eng: 'Page {n}', vie: 'Trang {n}' },

    /* ---------- 語音控制 ---------- */
    'audio.title': { yue: '🎧 語音導聽', zho: '🎧 语音导听', eng: '🎧 Audio guide', vie: '🎧 Hướng dẫn âm thanh' },
    'audio.play': { yue: '▶ 播放本頁', zho: '▶ 播放本页', eng: '▶ Play page', vie: '▶ Phát trang này' },
    'audio.pause': { yue: '⏸ 暫停', zho: '⏸ 暂停', eng: '⏸ Pause', vie: '⏸ Tạm dừng' },
    'audio.resume': { yue: '▶ 繼續', zho: '▶ 继续', eng: '▶ Resume', vie: '▶ Tiếp tục' },
    'audio.stop': { yue: '⏹ 停止', zhou: '', zho: '⏹ 停止', eng: '⏹ Stop', vie: '⏹ Dừng' },
    'audio.prevSeg': { yue: '上一段', zho: '上一段', eng: 'Previous section', vie: 'Đoạn trước' },
    'audio.nextSeg': { yue: '下一段', zho: '下一段', eng: 'Next section', vie: 'Đoạn kế tiếp' },
    'audio.speed': { yue: '語速', zho: '语速', eng: 'Speed', vie: 'Tốc độ' },
    'audio.wake': { yue: '📱 屏幕常亮', zho: '📱 屏幕常亮', eng: '📱 Keep screen on', vie: '📱 Giữ màn hình sáng' },
    'audio.wakeOn': { yue: '📱 屏幕常亮：開', zho: '📱 屏幕常亮：开', eng: '📱 Screen stays on', vie: '📱 Màn hình: Bật' },
    'audio.wakeTip': { yue: '打坐時保持螢幕唔熄', zho: '打坐时保持屏幕不熄', eng: 'Keeps the screen awake while you meditate', vie: 'Giữ màn hình sáng khi thiền' },
    'audio.dl': { yue: '⬇ 離線語音', zho: '⬇ 离线语音', eng: '⬇ Offline audio', vie: '⬇ Âm thanh ngoại tuyến' },
    'audio.idle': { yue: '未播放 — 按「播放本頁」由第一段開始；每段左上角 ▶ 可單獨播', zho: '未播放 — 按「播放本页」由第一段开始；每段左上角 ▶ 可单独播', eng: 'Not playing — press "Play page" to start from the first section; tap ▶ at the left of any paragraph to play it alone.', vie: 'Chưa phát — nhấn "Phát trang này" để bắt đầu từ đoạn đầu; nhấn ▶ ở góc trái mỗi đoạn để nghe riêng.' },
    'audio.pagePlaying': { yue: '第 {n} 頁 · 整頁連播中…', zho: '第 {n} 页 · 整页连播中…', eng: 'Page {n} · playing whole page…', vie: 'Trang {n} · đang phát cả trang…' },
    'audio.metaPage': { yue: '第 {n} 頁 · {lang} · {mode} · {pos} / {dur}', zho: '第 {n} 页 · {lang} · {mode} · {pos} / {dur}', eng: 'Page {n} · {lang} · {mode} · {pos} / {dur}', vie: 'Trang {n} · {lang} · {mode} · {pos} / {dur}' },
    'audio.meta': { yue: '第 {n} / {t} 段 · {lang} · {mode}', zho: '第 {n} / {t} 段 · {lang} · {mode}', eng: 'Section {n} of {t} · {lang} · {mode}', vie: 'Đoạn {n} / {t} · {lang} · {mode}' },
    'audio.modeOrig': { yue: '原裝', zho: '原装', eng: 'Original', vie: 'Bản gốc' },
    'audio.modePlain': { yue: '白話', zho: '白话', eng: 'Plain', vie: 'Dễ hiểu' },
    'audio.hintCover': { yue: '第 1 頁係封面（冇聲）— 撳「▶ 播放本頁」，我會自動跳去第 2 頁開始播', zho: '第 1 页是封面（没有声音）— 点「▶ 播放本页」，会自动跳到第 2 页开始播', eng: 'Page 1 is the cover (no audio) — press \u201c▶ Play page\u201d and it moves to page 2 and starts', vie: 'Trang 1 là trang bìa (không có âm thanh) — nhấn \u201c▶ Phát trang này\u201d, hệ thống sẽ chuyển sang trang 2 và bắt đầu phát' },
    'audio.hintToc': { yue: '本頁係目錄／版權頁，冇語音段落 — 按「下一頁 ▸」開始聽', zho: '本页是目录／版权页，没有语音段落 — 按「下一页 ▸」开始听', eng: 'This is the table of contents / copyright page, it has no audio — press "Next →" to start listening', vie: 'Đây là trang mục lục / bản quyền, không có âm thanh — nhấn "Trang sau →" để bắt đầu nghe' },
    'audio.autoNext': { yue: '播完本頁自動接下一頁', zho: '播完本页自动接下一页', eng: 'Continue to the next page automatically', vie: 'Tự động sang trang tiếp theo' },
    'audio.blocked': { yue: '系統暫停咗播放，撳「▶ 繼續播放」恢復', zho: '系统暂停了播放，点「▶ 继续播放」恢复', eng: 'The system paused playback — tap "▶ Resume" to continue', vie: 'Hệ thống đã tạm dừng — nhấn "▶ Tiếp tục" để phát lại' },
    'audio.resumeBtn': { yue: '▶ 繼續播放', zho: '▶ 继续播放', eng: '▶ Resume playing', vie: '▶ Tiếp tục phát' },

    /* ---------- 提示 ---------- */
    'toast.jump': { yue: '封面頁冇聲，已自動跳去第 {n} 頁 ▶ 開始播放', zho: '封面页没有声音，已自动跳到第 {n} 页 ▶ 开始播放', eng: 'Cover page has no audio — moved to page {n} and started playing ▶', vie: 'Trang bìa không có âm thanh — đã chuyển sang trang {n} và bắt đầu phát ▶' },
    'toast.last': { yue: '已到最後一頁有聲嘅內容', zho: '已到最后一页有声音的内容', eng: 'This is the last page with audio', vie: 'Đây là trang cuối có âm thanh' },
    'toast.done': { yue: '本頁已播完', zho: '本页已播完', eng: 'Finished this page', vie: 'Đã phát xong trang này' },
    'toast.all': { yue: '全書已播完，功德圓滿 🙏', zho: '全书已播完，功德圆满 🙏', eng: 'The whole manual is finished — well done 🙏', vie: 'Đã phát xong toàn bộ sách 🙏' },
    'toast.wakeOn': { yue: '屏幕會保持常亮，唔會自動熄', zho: '屏幕会保持常亮，不会自动熄灭', eng: 'The screen will stay on', vie: 'Màn hình sẽ luôn sáng' },
    'toast.wakeOff': { yue: '已取消保持常亮', zho: '已取消保持常亮', eng: 'Keep-screen-on cancelled', vie: 'Đã tắt giữ màn hình sáng' },
    'toast.wakeFail': { yue: '未能保持常亮：{err}', zho: '未能保持常亮：{err}', eng: 'Could not keep the screen on: {err}', vie: 'Không thể giữ màn hình sáng: {err}' },

    /* ---------- 離線語音面板 ---------- */
    'dl.title': { yue: '離線語音', zho: '离线语音', eng: 'Offline audio', vie: 'Âm thanh ngoại tuyến' },
    'dl.chooseTitle': { yue: '首次使用 · 把語音存落手機', zho: '首次使用 · 把语音存到手机', eng: 'First time · Store the audio on your phone', vie: 'Lần đầu · Lưu âm thanh vào điện thoại' },
    'dl.chooseDesc': { yue: '存好之後，就算冇網絡、飛航模式、地鐵入隧道都聽得。語音存喺手機瀏覽器儲存空間（唔會入手機相簿），只下載一次，之後唔會再問你。', zho: '存好之后，就算没有网络、飞行模式、地铁进隧道都听得。语音存在手机浏览器存储空间（不会进手机相册），只下载一次，之后不会再问你。', eng: 'Once stored, playback works with no network, in airplane mode, or in a tunnel. The audio lives in the phone browser storage (not your photo library) and is downloaded only once.', vie: 'Sau khi lưu, vẫn nghe được khi không có mạng, ở chế độ máy bay, hay trong tàu điện ngầm. Âm thanh nằm trong bộ nhớ trình duyệt của điện thoại (không vào thư viện ảnh), chỉ tải một lần.' },
    'dl.chooseOnly': { yue: '⚡ 已幫你預設只下載「你而家用緊嘅語言」（最快）。想埋其他語言，自己再勾。', zho: '⚡ 已帮你预设只下载「你现在用的语言」（最快）。要其他语言，自己再勾。', eng: '⚡ Pre-selected only your current language for the fastest download. Tick more if you want other languages.', vie: '⚡ Đã chọn sẵn chỉ ngôn ngữ bạn đang dùng để tải nhanh nhất. Đánh dấu thêm nếu muốn ngôn ngữ khác.' },
    'dl.langSize': { yue: '約 {n} MB', zho: '约 {n} MB', eng: 'about {n} MB', vie: 'khoảng {n} MB' },
    'dl.otherManual': { yue: '同時下載 {name}', zho: '同时下载 {name}', eng: 'Also download {name}', vie: 'Tải thêm {name}' },
    'dl.selected': { yue: '已選約 {n} MB', zho: '已选约 {n} MB', eng: 'Selected: about {n} MB', vie: 'Đã chọn khoảng {n} MB' },
    'dl.tip': { yue: '下載期間請保持畫面開啟。中途中斷都唔怕，下次開啟會自動續傳。', zho: '下载期间请保持画面开启。中途中断也不怕，下次开启会自动续传。', eng: 'Keep the screen on while downloading. If it stops, it resumes automatically next time.', vie: 'Giữ màn hình bật khi tải. Nếu bị gián đoạn, lần sau sẽ tự tải tiếp.' },
    'dl.start': { yue: '開始下載', zho: '开始下载', eng: 'Start download', vie: 'Bắt đầu tải' },
    'dl.later': { yue: '稍後（先用串流）', zho: '稍后（先用串流）', eng: 'Later (stream only)', vie: 'Để sau (phát trực tuyến)' },
    'dl.downloading': { yue: '正在下載語音', zho: '正在下载语音', eng: 'Downloading audio', vie: 'Đang tải âm thanh' },
    'dl.paused': { yue: '已暫停', zho: '已暂停', eng: 'Paused', vie: 'Đã tạm dừng' },
    'dl.pause': { yue: '暫停', zho: '暂停', eng: 'Pause', vie: 'Tạm dừng' },
    'dl.resume': { yue: '繼續下載', zho: '继续下载', eng: 'Resume download', vie: 'Tiếp tục tải' },
    'dl.collapse': { yue: '收埋', zho: '收起', eng: 'Close', vie: 'Đóng' },
    'dl.doneTitle': { yue: '✓ 語音已存好', zho: '✓ 语音已存好', eng: '✓ Audio stored on this phone', vie: '✓ Đã lưu âm thanh' },
    'dl.doneDesc': { yue: '之後冇網絡都聽得。已存 {n} 頁語音（每頁一個檔，連住播）。', zho: '之后没有网络也听得。已存 {n} 页语音（每页一个档，连着播）。', eng: 'You can listen with no network from now on. {n} pages stored.', vie: 'Từ giờ vẫn nghe được khi không có mạng. Đã lưu {n} trang.' },
    'dl.finish': { yue: '完成', zho: '完成', eng: 'Done', vie: 'Xong' },
    'dl.clear': { yue: '清除', zho: '清除', eng: 'Clear', vie: 'Xóa' },
    'dl.manageTitle': { yue: '離線語音狀態', zho: '离线语音状态', eng: 'Offline audio status', vie: 'Trạng thái âm thanh ngoại tuyến' },
    'dl.manageDesc': { yue: '已存 {n} 頁語音喺本機。{plan}', zho: '已存 {n} 页语音在本机。{plan}', eng: '{n} pages are stored on this phone. {plan}', vie: 'Đã lưu {n} trang trên máy. {plan}' },
    'dl.managePlan': { yue: '你已選擇：{manuals} · {langs}', zho: '你已选择：{manuals} · {langs}', eng: 'Your selection: {manuals} · {langs}', vie: 'Bạn đã chọn: {manuals} · {langs}' },
    'dl.manageNoPlan': { yue: '未設定下載計劃。', zho: '未设置下载计划。', eng: 'No download plan set yet.', vie: 'Chưa thiết lập kế hoạch tải.' },
    'dl.downloadMissing': { yue: '下載缺少嘅語音', zho: '下载缺少的语音', eng: 'Download the missing audio', vie: 'Tải phần âm thanh còn thiếu' },
    'dl.downloadAll': { yue: '下載全部四語', zho: '下载全部四语', eng: 'Download all four languages', vie: 'Tải cả 4 ngôn ngữ' },
    'dl.clearTip': { yue: '清除只會刪除本機語音，唔會影響系統。', zho: '清除只会删除本机语音，不会影响系统。', eng: 'Clearing only removes the audio stored on this phone.', vie: 'Xóa chỉ gỡ âm thanh trên máy, không ảnh hưởng hệ thống.' },
    'dl.clearConfirm': { yue: '確定清除本機所有已下載語音？（之後要重新下載）', zho: '确定清除本机所有已下载语音？（之后要重新下载）', eng: 'Clear all downloaded audio on this phone? (You will need to download again)', vie: 'Xóa toàn bộ âm thanh đã tải trên máy? (Sẽ phải tải lại)' },
    'dl.cleared': { yue: '已清除。', zho: '已清除。', eng: 'Cleared.', vie: 'Đã xóa.' },
    'dl.stat': { yue: '{d} / {t} 段{eta}', zho: '{d} / {t} 段{eta}', eng: '{d} of {t} sections{eta}', vie: '{d} / {t} đoạn{eta}' },
    'dl.etaMin': { yue: ' · 剩約 {n} 分鐘', zho: ' · 剩约 {n} 分钟', eng: ' · about {n} min left', vie: ' · còn khoảng {n} phút' },
    'dl.etaSec': { yue: ' · 剩約 {n} 秒', zho: ' · 剩约 {n} 秒', eng: ' · about {n} s left', vie: ' · còn khoảng {n} giây' },
    'dl.fail': { yue: ' · 失敗 {n}', zho: ' · 失败 {n}', eng: ' · {n} failed', vie: ' · {n} lỗi' },
    'dl.noBrowser': { yue: '此瀏覽器不支援離線儲存', zho: '此浏览器不支持离线存储', eng: 'This browser cannot store audio offline', vie: 'Trình duyệt này không lưu được âm thanh ngoại tuyến' },
    'dl.errorTitle': { yue: '下載出錯：', zho: '下载出错：', eng: 'Download error:', vie: 'Lỗi tải xuống:' },
    'dl.close': { yue: '關閉', zho: '关闭', eng: 'Close', vie: 'Đóng' },
    'dl.listFail': { yue: '清單載入失敗，請檢查網絡', zho: '清单加载失败，请检查网络', eng: 'Could not load the audio list. Check your connection.', vie: 'Không tải được danh sách âm thanh. Hãy kiểm tra mạng.' },
    'dl.needLang': { yue: '請最少揀一種語言', zho: '请最少选一种语言', eng: 'Please tick at least one language', vie: 'Hãy chọn ít nhất một ngôn ngữ' },
    'dl.prepTitle': { yue: '正在預存文字內容', zho: '正在预存文字内容', eng: 'Saving the text content', vie: 'Đang lưu nội dung chữ' },
    'dl.prepDesc': { yue: '將全部頁面文字存入本機，之後斷網都可以翻頁對照。只需幾秒。', zho: '将全部页面文字存入本机，之后断网都可以翻页对照。只需几秒。', eng: 'Storing every page of text on this device so you can read offline too. Takes a few seconds.', vie: 'Đang lưu toàn bộ chữ vào máy để đọc ngoại tuyến. Chỉ vài giây.' },
    'dl.doneNew': { yue: '今次新下載 {n} 個檔案。', zho: '本次新下载 {n} 个文件。', eng: '{n} files downloaded this time.', vie: 'Đã tải mới {n} tệp lần này.' },
    'dl.doneFail': { yue: '有 {n} 個檔案未能下載（網絡中斷）。再按「下載缺少嘅語音」會自動補回。', zho: '有 {n} 个文件未能下载（网络中断）。再按「下载缺少的语音」会自动补回。', eng: '{n} files could not be downloaded (connection dropped). Press "Download the missing audio" to top them up.', vie: '{n} tệp chưa tải được (mất kết nối). Nhấn "Tải phần âm thanh còn thiếu" để tải bù.' },
    'audio.langMissing': { yue: '「{lang}」嘅語音未存到本機，離線播唔到。請連接網絡，或去「⬇ 離線語音」下載呢個語言。', zho: '「{lang}」的语音未存到本机，离线播不到。请连接网络，或去「⬇ 离线语音」下载这个语言。', eng: 'The {lang} audio is not stored on this phone, so it cannot play offline. Connect to the internet, or use "⬇ Offline audio" to download that language.', vie: 'Âm thanh {lang} chưa lưu trên máy nên không phát được khi ngoại tuyến. Hãy kết nối mạng hoặc dùng "⬇ Âm thanh ngoại tuyến" để tải ngôn ngữ đó.' },
    'audio.missingStop': { yue: '呢幾段語音未存到本機，已暫停。請連接網絡，或去「⬇ 離線語音」補下載。', zho: '这几段语音未存到本机，已暂停。请连接网络，或去「⬇ 离线语音」补下载。', eng: 'Some sections are not stored on this phone, so playback stopped. Connect to the internet, or use "⬇ Offline audio" to download them.', vie: 'Một số đoạn chưa lưu trên máy nên đã dừng phát. Hãy kết nối mạng hoặc dùng "⬇ Âm thanh ngoại tuyến" để tải bù.' },

    /* ---------- 符號圖鑑 ---------- */
    'sym.title': { yue: 'Karuna Ki 符號圖鑑', zho: 'Karuna Ki 符号图鉴', eng: 'Karuna Ki Symbol Chart', vie: 'Bảng Ký hiệu Karuna Ki' },
    'sym.sub': { yue: '原版符號圖 + 手冊原文對照 · 點圖下面睇說明', zho: '原版符号图 + 手册原文对照 · 点图下面看说明', eng: 'Original symbol drawings + manual text — tap a card to read', vie: 'Hình ký hiệu gốc + đối chiếu văn bản — chạm thẻ để đọc' },
    'sym.tabMain': { yue: '原文', zho: '原文', eng: 'Original', vie: 'Bản gốc' },
    'sym.tabYue': { yue: '粵語', zho: '粤语', eng: 'Cantonese', vie: 'Tiếng Quảng' },
    'sym.tabPlain': { yue: '白話', zho: '白话', eng: 'Plain', vie: 'Dễ hiểu' },
    'sym.tabEn': { yue: 'English', zho: 'English', eng: 'English', vie: 'English' },
    'sym.noimg': { yue: '公開網站暫時未有原版圖', zho: '公开网站暂时没有原版图', eng: 'No original drawing available yet', vie: 'Chưa có hình gốc' },
    'sym.poster': { yue: '📜 原裝 12 符號總覽圖', zho: '📜 原装 12 符号总览图', eng: '📜 Original 12-symbol chart', vie: '📜 Bảng 12 ký hiệu gốc' },
    'sym.back': { yue: '← 返回手冊列表', zho: '← 返回手册列表', eng: '← Back to manual list', vie: '← Quay lại danh sách' },
    'sym.note1': { yue: '符號圖片來源：Karuna Reiki 公開網站 reiki.info（私人學習用途）。', zho: '符号图片来源：Karuna Reiki 公开网站 reiki.info（私人学习用途）。', eng: 'Symbol images: public Karuna Reiki site reiki.info (private study use).', vie: 'Hình ký hiệu: trang công khai reiki.info (dùng học tập cá nhân).' },
    'sym.note2': { yue: '文字內容來自《Aimee Phlegar 導師手冊》與《Vincent Amador 無上靈氣手冊》繁體中文版 + 白話解釋。', zho: '文字内容来自《Aimee Phlegar 导师手册》与《Vincent Amador 无上灵气手册》繁体中文版 + 白话解释。', eng: 'Text from the Aimee Phlegar and Vincent Amador manuals (Chinese translation) plus plain-language explanations.', vie: 'Văn bản lấy từ sách tay Aimee Phlegar và Vincent Amador (bản Trung) kèm phần giải dễ hiểu.' },
    'sym.note3': { yue: '想聽每個符號嘅示範說明，請入入手冊對應頁按「▶ 播放本頁」。', zho: '想听每个符号的示范说明，请进入手册对应页按「▶ 播放本页」。', eng: 'To hear the spoken description, open the linked manual page and press "Play page".', vie: 'Để nghe thuyết minh, mở trang sách tương ứng và nhấn "Phát trang này".' },
    'sym.noteAll': { yue: '符號圖片來源：Karuna Reiki 公開網站 reiki.info（私人學習用途）。<br>文字內容來自《Aimee Phlegar 導師手冊》與《Vincent Amador 無上靈氣手冊》繁體中文版 + 白話解釋。<br>想聽每個符號嘅示範說明，請入入手冊對應頁按「▶ 播放本頁」。', zho: '符号图片来源：Karuna Reiki 公开网站 reiki.info（私人学习用途）。<br>文字内容来自《Aimee Phlegar 导师手册》与《Vincent Amador 无上灵气手册》繁体中文版 + 白话解释。<br>想听每个符号的示范说明，请进入手册对应页按「▶ 播放本页」。', eng: 'Symbol images: public Karuna Reiki site reiki.info (private study use).<br>Text from the Aimee Phlegar and Vincent Amador manuals (Chinese) plus plain-language explanations.<br>To hear the spoken description, open the linked manual page and press "Play page".', vie: 'Hình ký hiệu: trang công khai reiki.info (dùng học tập cá nhân).<br>Văn bản từ sách tay Aimee Phlegar và Vincent Amador (bản Trung) kèm phần giải dễ hiểu.<br>Để nghe thuyết minh, mở trang sách tương ứng và nhấn "Phát trang này".' },
    'sym.advNote': { yue: '進階 Karuna 符號，本手冊未收錄專章。', zho: '进阶 Karuna 符号，本手册未收录专章。', eng: 'Advanced Karuna symbol — no dedicated chapter in these manuals.', vie: 'Ký hiệu Karuna nâng cao — sách này chưa có chương riêng.' },
    'sym.aimeeLink': { yue: 'Aimee 手冊 第 {n} 頁', zho: 'Aimee 手册 第 {n} 页', eng: 'Aimee manual p.{n}', vie: 'Sách Aimee trang {n}' },
    'sym.vincentLink': { yue: 'Vincent 手冊 第 {n} 頁', zho: 'Vincent 手册 第 {n} 页', eng: 'Vincent manual p.{n}', vie: 'Sách Vincent trang {n}' },
    'sym.docTitle': { yue: 'Karuna Ki 符號圖鑑 · WIN神 無上靈氣', zho: 'Karuna Ki 符号图鉴 · WIN神 无上灵气', eng: 'Karuna Ki Symbol Chart · WIN神 Karuna Ki', vie: 'Bảng Ký hiệu Karuna Ki · WIN神 Karuna Ki' },
    'sym.metaDesc': { yue: 'Karuna Ki 全部符號原版圖 + 手冊原文對照（粵語／白話／English）', zho: 'Karuna Ki 全部符号原版图 + 手册原文对照（粤语／白话／English）', eng: 'Every Karuna Ki symbol drawing with the original manual text (Cantonese / plain Chinese / English).', vie: 'Toàn bộ hình ký hiệu Karuna Ki kèm văn bản gốc (Quảng / dễ hiểu / English).' },
    'sym.loading': { yue: '載入中…', zho: '载入中…', eng: 'Loading…', vie: 'Đang tải…' },
    'sym.fail': { yue: '符號資料載入失敗：{msg}', zho: '符号资料载入失败：{msg}', eng: 'Could not load the symbol data: {msg}', vie: 'Không tải được dữ liệu ký hiệu: {msg}' },
    'sym.close': { yue: '關閉', zho: '关闭', eng: 'Close', vie: 'Đóng' },
    'sym.posterAlt': { yue: '原裝 12 符號總覽圖', zho: '原装 12 符号总览图', eng: 'Original 12-symbol chart', vie: 'Bảng 12 ký hiệu gốc' },
    'sym.logoAlt': { yue: 'WIN神 無上靈氣', zho: 'WIN神 无上灵气', eng: 'WIN神 Karuna Ki', vie: 'WIN神 Karuna Ki' },
    'sym.g1': { yue: '一級 · 淨化與基礎', zho: '一级 · 净化与基础', eng: 'Level I · Purification & Foundation', vie: 'Cấp I · Thanh lọc & Nền tảng' },
    'sym.g2': { yue: '二級 · 高我與實現', zho: '二级 · 高我与实现', eng: 'Level II · Higher Self & Manifestation', vie: 'Cấp II · Chân ngã & Hiện thực hóa' },
    'sym.g3': { yue: '大師級 · 系統核心', zho: '大师级 · 系统核心', eng: 'Master · Core of the system', vie: 'Bậc thầy · Cốt lõi hệ thống' },
    'sym.g4': { yue: '進階 Karuna · 十六符號', zho: '进阶 Karuna · 十六符号', eng: 'Advanced Karuna · sixteen symbols', vie: 'Karuna nâng cao · mười sáu ký hiệu' },
    'sym.g5': { yue: '進階補充 · 舊系統四符', zho: '进阶补充 · 旧系统四符', eng: 'Advanced extras · four from the older system', vie: 'Bổ sung nâng cao · bốn ký hiệu hệ cũ' },

    /* ---------- 手冊頁：動態文字兜底 ---------- */
    'page.loading': { yue: '載入中…', zho: '载入中…', eng: 'Loading…', vie: 'Đang tải…' },
    'page.empty': { yue: '（此頁無內容）', zho: '（此页无内容）', eng: '(No content on this page)', vie: '(Trang này không có nội dung)' },
    'page.fail': { yue: '載入失敗：{msg}', zho: '载入失败：{msg}', eng: 'Failed to load: {msg}', vie: 'Tải thất bại: {msg}' },
    'page.labelHead': { yue: '標題', zho: '标题', eng: 'Heading', vie: 'Tiêu đề' },
    'page.labelToc': { yue: '目錄', zho: '目录', eng: 'Contents', vie: 'Mục lục' },
    'page.labelOrig': { yue: '原裝講解 · {lang}', zho: '原装讲解 · {lang}', eng: 'Original text · {lang}', vie: 'Bản gốc · {lang}' },
    'page.labelPlain': { yue: '白話解釋 · 人人聽得明', zho: '白话解释 · 人人听得明', eng: 'Plain explanation · everyday words', vie: 'Giải dễ hiểu · lời thường ngày' },
    'audio.hintIos': { yue: 'iPhone 鎖屏時系統會暫停網頁音頻。撳「📱 屏幕常亮」用打坐就唔會熄；想要真正鎖屏連播，就要打包成原生 App。', zho: 'iPhone 锁屏时系统会暂停网页音频。点「📱 屏幕常亮」打坐就不会熄灭；想要真正锁屏连播，就要打包成原生 App。', eng: 'iPhone pauses web audio when the screen locks. Use “📱 Keep screen on” while you meditate; true lock-screen playback needs a native app.', vie: 'iPhone sẽ dừng âm thanh web khi khóa màn hình. Hãy dùng “📱 Giữ màn hình sáng” khi thiền; muốn phát khi khóa màn hình thật sự thì cần ứng dụng gốc.' },
    'audio.cardAria': { yue: '語音控制', zho: '语音控制', eng: 'Audio controls', vie: 'Điều khiển âm thanh' },
    'audio.miniAria': { yue: '浮動播放控制', zho: '浮动播放控制', eng: 'Floating playback controls', vie: 'Điều khiển phát nổi' },
    'audio.resumeFloat': { yue: '▶ 繼續播放', zho: '▶ 继续播放', eng: '▶ Resume', vie: '▶ Tiếp tục' },
    'page.docTitleA': { yue: 'WIN神 無上靈氣導師手冊 · Aimee Phlegar 版', zho: 'WIN神 无上灵气导师手册 · Aimee Phlegar 版', eng: 'WIN神 Karuna Ki · Instructor Manual, Aimee Phlegar Edition', vie: 'WIN神 Karuna Ki · Sổ tay giảng viên, bản Aimee Phlegar' },
    'page.docTitleV': { yue: 'WIN神 無上靈氣手冊 · Vincent Amador 版', zho: 'WIN神 无上灵气手册 · Vincent Amador 版', eng: 'WIN神 Karuna Ki · Manual, Vincent Amador Edition', vie: 'WIN神 Karuna Ki · Sổ tay, bản Vincent Amador' },
    'page.metaDescA': { yue: '原裝手冊四語教學系統 · 51 頁 — 四語對照、原裝講解與白話解釋、逐頁語音導引、離線收聽', zho: '原装手册四语教学系统 · 51 页 — 四语对照、原装讲解与白话解释、逐页语音导引、离线收听', eng: 'Original manual in four languages · 51 pages — four-language text, original and plain explanations, per-page narration, offline listening', vie: 'Sách gốc bốn ngôn ngữ · 51 trang — văn bản bốn ngôn ngữ, giải thích bản gốc và dễ hiểu, lời đọc từng trang, nghe ngoại tuyến' },
    'page.metaDescV': { yue: '原裝手冊四語教學系統 · 40 頁 — 四語對照、原裝講解與白話解釋、逐頁語音導引、離線收聽', zho: '原装手册四语教学系统 · 40 页 — 四语对照、原装讲解与白话解释、逐页语音导引、离线收听', eng: 'Original manual in four languages · 40 pages — four-language text, original and plain explanations, per-page narration, offline listening', vie: 'Sách gốc bốn ngôn ngữ · 40 trang — văn bản bốn ngôn ngữ, giải thích bản gốc và dễ hiểu, lời đọc từng trang, nghe ngoại tuyến' },

    /* ---------- 手冊說明（教學說明頁） ---------- */
    'notes.h1': { yue: '使用說明 · WIN神 無上靈氣導師手冊', zho: '使用说明 · WIN神 无上灵气导师手册', eng: 'How to use · WIN神 Karuna Ki Manual', vie: 'Hướng dẫn sử dụng · WIN神 Sổ tay Karuna Ki' },
    'notes.p1': { yue: '本系統以原裝手冊為底本，提供四語對照、原裝講解與白話解釋，以及逐頁語音導引。語音全部採用男聲預錄音檔，適合打坐、靜坐時聆聽。', zho: '本系统以原装手册为底本，提供四语对照、原装讲解与白话解释，以及逐页语音导引。语音全部采用男声预录音档，适合打坐、静坐时聆听。', eng: 'Built from the original manual, with four-language text, original explanations, plain-language explanations and per-page male-voice narration — ideal for meditation.', vie: 'Dựa trên sách gốc, có 4 ngôn ngữ, giải thích bản gốc lẫn dễ hiểu, kèm lời đọc nam giọng từng trang — rất hợp ngồi thiền.' },
    'notes.h2': { yue: '一、四語切換', zho: '一、四语切换', eng: '1. Switching language', vie: '1. Đổi ngôn ngữ' },
    'notes.p2': { yue: '頁首四個語言鍵：粵語／普通話／English／Tiếng Việt。按下後整頁文字、介面按鈕同語音會一齊切換。', zho: '页首四个语言键：粤语／普通话／English／Tiếng Việt。按下后整页文字、界面按钮与语音会一起切换。', eng: 'The four tabs at the top switch the text, every button and the narration together.', vie: 'Bốn nút ngôn ngữ trên đầu trang đổi cả văn bản, nút bấm và giọng đọc.' },
    'notes.h3': { yue: '二、原裝講解 vs 白話解釋', zho: '二、原装讲解 vs 白话解释', eng: '2. Original vs plain explanation', vie: '2. Giải thích bản gốc và bản dễ hiểu' },
    'notes.p3': { yue: '原裝講解：忠於手冊原文翻譯，保留原有觀點、次序同專有名詞（例如 Karuna Ki、點化、符號名），適合對照原文研讀。白話解釋：將每一段「講咗乜」用最通俗嘅話再講一次，唔係另加新觀點，只係將原意變得好明。打坐時聽呢個版本最易吸收。可用「原裝＋白話／只看原裝／只看白話」切換顯示。', zho: '原装讲解：忠于手册原文翻译，保留原有观点、次序与专有名词（例如 Karuna Ki、点化、符号名），适合对照原文研读。白话解释：将每一段「讲了什么」用最通俗的话再讲一次，不是另加新观点，只是把原意变得好懂。打坐时听这个版本最易吸收。可用「原装＋白话／只看原装／只看白话」切换显示。', eng: 'Original: a faithful translation of the manual, keeping its order and key terms. Plain: the same meaning said in everyday words — easiest to absorb while meditating. Toggle with the three buttons.', vie: 'Bản gốc: dịch sát sách, giữ nguyên thứ tự và thuật ngữ. Bản dễ hiểu: nói lại thật đơn giản, dễ ngấm nhất khi thiền. Chuyển bằng ba nút phía trên.' },
    'notes.h4': { yue: '三、語音播放（控制列永遠喺頁面頂，唔會收埋）', zho: '三、语音播放（控制列永远在页面顶部，不会收起）', eng: '3. Audio playback (the control bar is always visible)', vie: '3. Phát âm thanh (thanh điều khiển luôn hiện ở trên)' },
    'notes.p4': { yue: '全頁播放：按「▶ 播放本頁」，由第一段順序播到尾。分段播放：每段文字左上角嘅 ▶，只播嗰一段。暫停／繼續：按 ⏸ 再按 ▶。停止：按 ⏹（或鍵盤 Esc）。上一段／下一段：⏮ ⏭（或鍵盤 ← →）。自動接頁：勾選後全書一路播落去。語速：0.85× 至 1.3×。封面同目錄頁本身冇語音，系統會提示並幫你跳去有語音嘅頁。任何時候只會有一把聲。', zho: '全页播放：按「▶ 播放本页」，由第一段顺序播到尾。分段播放：每段文字左上角的 ▶，只播那一段。暂停／继续：按 ⏸ 再按 ▶。停止：按 ⏹（或键盘 Esc）。上一段／下一段：⏮ ⏭（或键盘 ← →）。自动接页：勾选后全书一路播落去。语速：0.85× 至 1.3×。封面同目录页本身没有语音，系统会提示并帮你跳到有语音的页。任何时候只会有一把声。', eng: 'Play page plays the whole page in order. The small ▶ at the left of each paragraph plays that section alone. ⏸ pauses, ▶ resumes, ⏹ stops (or Esc). ⏮ ⏭ move between sections (or ← →). Tick "continue to the next page" to listen straight through. Speed 0.85×–1.3×. The cover and contents pages have no audio, so the system says so and moves you on. Only one voice plays at a time.', vie: 'Phát trang này phát tuần tự cả trang. Nút ▶ nhỏ ở góc trái mỗi đoạn phát riêng đoạn đó. ⏸ tạm dừng, ▶ tiếp tục, ⏹ dừng (Esc). ⏮ ⏭ chuyển đoạn (← →). Tích "tự động sang trang sau" để nghe liên tục. Tốc độ 0,85×–1,3×. Trang bìa và mục lục không có âm thanh, hệ thống sẽ báo và chuyển trang giúp bạn. Luôn chỉ có một giọng đọc.' },
    'notes.h5': { yue: '四、離線語音（首次使用下載一次，之後冇網絡都聽得）', zho: '四、离线语音（首次使用下载一次，之后没有网络也听得）', eng: '4. Offline audio (download once, then listen with no network)', vie: '4. Âm thanh ngoại tuyến (tải một lần, sau đó nghe không cần mạng)' },
    'notes.p5': { yue: '第一次開啟會問你「把語音存落手機」，已預先勾選四種語言，按「開始下載」即可。下載期間可以照睇書；中斷都唔怕，下次開啟會自動續傳。完成後，飛行模式、地鐵、離線都照樣播得。日後想補下載或清除，可按「⬇ 離線語音」。語音存喺手機瀏覽器嘅儲存空間，唔會入手機相簿。', zho: '第一次开启会问你「把语音存到手机」，已预先勾选四种语言，按「开始下载」即可。下载期间可以照看书；中断也不怕，下次开启会自动续传。完成后，飞行模式、地铁、离线都照样播得。日后想补下载或清除，可按「⬇ 离线语音」。语音存在手机浏览器的存储空间，不会进手机相册。', eng: 'On first launch the app asks to store the audio on your phone (all four languages pre-ticked) — press "Start download". You can keep reading while it downloads; if it stops it resumes next time. After that, airplane mode or offline still plays. Use "⬇ Offline audio" later to top up or clear. The audio lives in browser storage, not your photo library.', vie: 'Lần đầu mở app, hệ thống hỏi có lưu âm thanh vào máy không (4 ngôn ngữ đã chọn sẵn) — nhấn "Bắt đầu tải". Bạn vẫn đọc được trong lúc tải; nếu bị ngắt sẽ tự tải tiếp. Xong rồi thì chế độ máy bay vẫn phát được. Nút "⬇ Âm thanh ngoại tuyến" để tải thêm hoặc xóa. Âm thanh nằm trong bộ nhớ trình duyệt, không vào thư viện ảnh.' },
    'notes.h6': { yue: '五、打坐／靜坐建議用法', zho: '五、打坐／静坐建议用法', eng: '5. Suggested practice', vie: '5. Gợi ý thực tập' },
    'notes.p6': { yue: '先揀「只看白話」，按「▶ 播放本頁」，閉目聆聽。勾選「自動接頁」，由第一頁一路聽落去。想對照原文時，轉「原裝＋白話」逐段研讀。建議先下載離線語音，手機熄屏或飛航模式都唔會斷。iPhone 鎖屏會暫停網頁音頻，可撳「📱 屏幕常亮」保持畫面；Android 建議將 Chrome 嘅「電池／應用程式電量」設為「不受限制」，鎖屏就唔會停。', zho: '先选「只看白话」，按「▶ 播放本页」，闭目聆听。勾选「自动接页」，由第一页一路听下去。想对照原文时，转「原装＋白话」逐段研读。建议先下载离线语音，手机熄屏或飞行模式都不会断。iPhone 锁屏会暂停网页音频，可点「📱 屏幕常亮」保持画面；Android 建议将 Chrome 的「电池／应用电量」设为「不受限制」，锁屏就不会停。', eng: 'Choose "Plain only", press "Play page" and listen with eyes closed. Tick "continue to the next page" to listen straight through. Switch to "Original + Plain" to study against the text. Download the audio first so nothing breaks in airplane mode. On iPhone, locking the screen pauses web audio — use "📱 Keep screen on"; on Android set Chrome battery use to Unrestricted.', vie: 'Chọn "Chỉ giải dễ hiểu", nhấn "Phát trang này" và nhắm mắt nghe. Tích "tự động sang trang sau" để nghe liên tục. Muốn đối chiếu thì chọn "Bản gốc + Dễ hiểu". Nên tải âm thanh trước để không bị gián đoạn ở chế độ máy bay. Trên iPhone, khóa màn hình sẽ dừng web audio — dùng nút "📱 Giữ màn hình sáng"; trên Android hãy đặt Chrome không bị giới hạn pin.' },
    'notes.h7': { yue: '六、符號圖鑑', zho: '六、符号图鉴', eng: '6. Symbol chart', vie: '6. Bảng ký hiệu' },
    'notes.p7': { yue: '全部 Karuna Ki 符號嘅原版畫法圖，同手冊原文對照（粵語／白話／English），可由「符號圖鑑」頁開啟。想聽示範說明就點入對應手冊頁按「▶ 播放本頁」。', zho: '全部 Karuna Ki 符号的原版画法图，同手册原文对照（粤语／白话／English），可由「符号图鉴」页开启。想听示范说明就点入对应手册页按「▶ 播放本页」。', eng: 'The symbol chart shows every Karuna Ki drawing together with the manual text in Cantonese, plain Chinese and English; open it from the home page, then tap the manual page link to hear it.', vie: 'Bảng ký hiệu có hình vẽ gốc của mọi ký hiệu Karuna Ki kèm văn bản Quang / Dễ hiểu / English; mở từ trang chủ, bấm vào trang sách để nghe.' },
    'notes.h8': { yue: '七、版面', zho: '七、版面', eng: '7. Layout', vie: '7. Bố cục' },
    'notes.p8': { yue: '深色（黑金）同淺色主題皆可，用頁首 ◐ 切換。頁次、語言、語速會記憶喺本機，下次開啟會回到上次狀態。', zho: '深色（黑金）与浅色主题皆可，用页首 ◐ 切换。页次、语言、语速会记忆在本机，下次开启会回到上次状态。', eng: 'Dark (black & gold) and light themes, switched with ◐ in the header. Your page, language and speed are remembered on the device.', vie: 'Có giao diện tối (đen-vàng) và sáng, đổi bằng ◐. Trang, ngôn ngữ, tốc độ được ghi nhớ trên máy.' },
    'notes.back': { yue: '← 返回手冊列表 / Back to manual list', zho: '← 返回手册列表 / Back to manual list', eng: '← Back to manual list', vie: '← Quay lại danh sách' },

    /* ---------- 首頁 ---------- */
    'home.tagA': { yue: '51 頁 · 1520 段', zho: '51 页 · 1520 段', eng: '51 pages · 1520 sections', vie: '51 trang · 1520 đoạn' },
    'home.tagV': { yue: '40 頁 · 1332 段', zho: '40 页 · 1332 段', eng: '40 pages · 1332 sections', vie: '40 trang · 1332 đoạn' },
    'home.tagS': { yue: '18 個符號 · 原版圖 + 原文對照', zho: '18 个符号 · 原版图 + 原文对照', eng: '18 symbols · original art + text', vie: '18 ký hiệu · hình gốc + đối chiếu' },
    'home.title': { yue: 'WIN神 無上靈氣', zho: 'WIN神 无上灵气', eng: 'WIN神 Karuna Ki', vie: 'WIN神 Karuna Ki' },
    'home.install': { yue: '⬇ 安裝到手機桌面', zho: '⬇ 安装到手机桌面', eng: '⬇ Install to home screen', vie: '⬇ Cài lên màn hình chính' },
    'home.installHint': { yue: 'iPhone：Safari 分享 →「加入主畫面」；Android：Chrome 右上角 →「安裝應用程式」。安裝後開啟即黑底金 logo，唔會白屏。', zho: 'iPhone：Safari 分享 →「加入主画面」；Android：Chrome 右上角 →「安装应用」。安装后开启即黑底金 logo，不会白屏。', eng: 'iPhone: Safari Share → "Add to Home Screen"; Android: Chrome menu → "Install app". Once installed it opens with a black-and-gold splash, never a white screen.', vie: 'iPhone: Safari Chia sẻ → "Thêm vào Màn hình chính"; Android: Chrome → "Cài đặt ứng dụng". Sau khi cài, app mở với nền đen logo vàng, không bao giờ màn hình trắng.' },
    'home.foot': { yue: '語音：粵語 WanLung／普通話 Yunxi／英文 Guy／越南 NamMinh，全部男聲、正常速度。', zho: '语音：粤语 WanLung／普通话 Yunxi／英文 Guy／越南 NamMinh，全部男声、正常速度。', eng: 'Voices: Cantonese WanLung · Mandarin Yunxi · English Guy · Vietnamese NamMinh — all male, normal speed.', vie: 'Giọng: Quan Truong Long · Phổ thu Vân Hy · Anh Guy · Việt Nam Minh — toàn nam, tốc độ bình thường.' },
    'home.fn': { yue: '系統功能：分段播放 · 全頁播放 · 暫停 · 停止 · 自動接頁 · 離線下載 · 四語切換 · 深淺色主題', zho: '系统功能：分段播放 · 全页播放 · 暂停 · 停止 · 自动接页 · 离线下载 · 四语切换 · 深浅色主题', eng: 'Features: section playback · page playback · pause · stop · auto next page · offline download · four languages · dark & light theme', vie: 'Tính năng: phát từng đoạn · phát cả trang · tạm dừng · dừng · tự động sang trang sau · tải ngoại tuyến · 4 ngôn ngữ · giao diện tối/sáng' },
    'home.aimeeDesc1': { yue: '完整 Karuna Ki 大師級課程：歷史、符號、點化、冥想、掃描、手印、遠距療癒。', zho: '完整 Karuna Ki 大师级课程：历史、符号、点化、冥想、扫描、手印、远距疗愈。', eng: 'The complete master course: history, symbols, attunement, meditation, scanning, hand positions and distant healing.', vie: 'Khoá học đầy đủ: lịch sử, ký hiệu, truyền đạt, thiền, quét, tay thức và chữa từ xa.' },
    'home.vincentDesc1': { yue: '創立者親著：Karuna Ki 的由來、三級點化系統、符號、冥想與治療流程，語氣直接坦率。', zho: '创立者亲著：Karuna Ki 的由来、三级点化系统、符号、冥想与治疗流程，语气直接坦率。', eng: 'Written by the founder: the origins of Karuna Ki, the three-level attunement, symbols, meditation and treatment, in a direct voice.', vie: 'Do chính người sáng lập viết: nguồn gốc Karuna Ki, truyền đạt 3 cấp, ký hiệu, thiền và quy trình trị liệu.' },
    'home.desc2': { yue: '四語對照、白話解釋、逐段男聲語音，打坐靜坐均可聆聽。', zho: '四语对照、白话解释、逐段男声语音，打坐静坐均可聆听。', eng: 'Four languages, plain-language notes and male narration for every section — listen while you meditate.', vie: 'Bốn ngôn ngữ, giải thích dễ hiểu, lời đọc nam từng đoạn — nghe khi thiền.' },
    'home.enter': { yue: '進入系統 →', zho: '进入系统 →', eng: 'Open →', vie: 'Mở →' },
    'home.share': { yue: '🔗 複製分享連結', zho: '🔗 复制分享链接', eng: '🔗 Copy share link', vie: '🔗 Sao chép liên kết' },
    'home.shareDone': { yue: '已複製，貼去畀朋友就得', zho: '已复制，贴给朋友就行', eng: 'Copied — just paste it to a friend', vie: 'Đã sao chép — dán cho bạn bè là được' },
    'home.openChart': { yue: '開啟圖鑑 →', zho: '打开图鉴 →', eng: 'Open chart →', vie: 'Mở bảng ký hiệu →' },

    /* ---------- 首頁：頁面標題、卡片標題、作者行 ---------- */
    'home.docTitle': { yue: 'WIN神 無上靈氣 · 原裝手冊四語教學系統', zho: 'WIN神 无上灵气 · 原装手册四语教学系统', eng: 'WIN神 Karuna Ki · Original Manuals in Four Languages', vie: 'WIN神 Karuna Ki · Sách gốc bốn ngôn ngữ' },
    'home.metaDesc': { yue: 'Karuna Ki 慈悲靈氣原裝手冊四語教學系統 — Aimee Phlegar 版與 Vincent Amador 版，原裝講解＋白話解釋，四語男聲語音導引，支援離線收聽', zho: 'Karuna Ki 慈悲灵气原装手册四语教学系统 — Aimee Phlegar 版与 Vincent Amador 版，原装讲解＋白话解释，四语男声语音导引，支持离线收听', eng: 'Karuna Ki original manuals in four languages — the Aimee Phlegar and Vincent Amador editions, with plain-language notes, male narration in four languages and offline listening.', vie: 'Sách gốc Karuna Ki bốn ngôn ngữ — bản Aimee Phlegar và Vincent Amador, giải thích dễ hiểu, lời đọc nam bốn ngôn ngữ, nghe được ngoại tuyến.' },
    'home.brand': { yue: 'WIN神 無上靈氣', zho: 'WIN神 无上灵气', eng: 'WIN神 Karuna Ki', vie: 'WIN神 Karuna Ki' },
    'home.brandSub': { yue: 'KARUNA KI · 四語教學', zho: 'KARUNA KI · 四语教学', eng: 'KARUNA KI · FOUR LANGUAGES', vie: 'KARUNA KI · BỐN NGÔN NGỮ' },
    'home.cardA': { yue: '導師手冊 · Aimee Phlegar 版', zho: '导师手册 · Aimee Phlegar 版', eng: 'Instructor Manual · Aimee Phlegar Edition', vie: 'Sổ tay giảng viên · Bản Aimee Phlegar' },
    'home.cardV': { yue: '無上靈氣手冊 · Vincent Amador 版', zho: '无上灵气手册 · Vincent Amador 版', eng: 'Karuna Ki Manual · Vincent Amador Edition', vie: 'Sổ tay Karuna Ki · Bản Vincent Amador' },
    'home.cardS': { yue: 'Karuna Ki 符號圖鑑', zho: 'Karuna Ki 符号图鉴', eng: 'Karuna Ki Symbol Chart', vie: 'Bảng Ký hiệu Karuna Ki' },
    'home.authorA': { yue: 'Aimee Phlegar ©2017', zho: 'Aimee Phlegar ©2017', eng: 'Aimee Phlegar ©2017', vie: 'Aimee Phlegar ©2017' },
    'home.authorV': { yue: 'Vincent Amador（Karuna Ki 創立者）', zho: 'Vincent Amador（Karuna Ki 创立者）', eng: 'Vincent Amador (founder of Karuna Ki)', vie: 'Vincent Amador (người sáng lập Karuna Ki)' },
    'home.authorS': { yue: 'Zonar · Halu · Harth · Rama · Gnosa · Kriya · Iava · Shanti · Om · Dumo · Raku · 火蛇', zho: 'Zonar · Halu · Harth · Rama · Gnosa · Kriya · Iava · Shanti · Om · Dumo · Raku · 火蛇', eng: 'Zonar · Halu · Harth · Rama · Gnosa · Kriya · Iava · Shanti · Om · Dumo · Raku · Fire Serpent', vie: 'Zonar · Halu · Harth · Rama · Gnosa · Kriya · Iava · Shanti · Om · Dumo · Raku · Lửa Xà' },
    'home.symDesc': { yue: '每個符號的原版畫法圖，連同手冊原文（粵語／白話／English）對照，一按跳去手冊對應頁播放說明。', zho: '每个符号的原版画法图，连同手册原文（粤语／白话／English）对照，一按跳去手册对应页播放说明。', eng: 'Every symbol’s original drawing, set beside the manual text (Cantonese / plain Chinese / English) — one tap opens the matching manual page and plays it.', vie: 'Hình vẽ gốc của từng ký hiệu, đặt cạnh văn bản sách (Quảng / dễ hiểu / English) — chạm một lần để mở trang sách tương ứng và phát.' },
    'home.copyPrompt': { yue: '複製呢條連結：', zho: '复制这条链接：', eng: 'Copy this link:', vie: 'Sao chép liên kết này:' },
    'home.tagS2': { yue: '22 個符號 · 原版圖 + 原文對照', zho: '22 个符号 · 原版图 + 原文对照', eng: '22 symbols · original art + text', vie: '22 ký hiệu · hình gốc + đối chiếu' },
  };

  function t(key, vars) {
    var e = D[key];
    if (!e) return key;
    var s = e[cur] || e.yue || key;
    if (vars) {
      s = s.replace(/\{(\w+)\}/g, function (m, k) {
        return vars[k] !== undefined ? vars[k] : m;
      });
    }
    return s;
  }

  function apply(lang) {
    if (LANGS.indexOf(lang) < 0) lang = 'yue';
    cur = lang;
    try { document.documentElement.setAttribute('lang', lang === 'zho' ? 'zh-Hans' : (lang === 'eng' ? 'en' : (lang === 'vie' ? 'vi' : 'zh-Hant'))); } catch (e) {}
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      el.innerHTML = t(el.getAttribute('data-i18n-html'));
    });
    document.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      el.title = t(el.getAttribute('data-i18n-title'));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    document.querySelectorAll('[data-i18n-alt]').forEach(function (el) {
      el.alt = t(el.getAttribute('data-i18n-alt'));
    });
    document.querySelectorAll('[data-i18n-content]').forEach(function (el) {
      el.setAttribute('content', t(el.getAttribute('data-i18n-content')));
    });
    if (window.KKOffline && window.KKOffline.repaint) window.KKOffline.repaint();
    try { localStorage.setItem('kk_lang', lang); } catch (e) {}
  }

  window.KK_I18N = {
    LANGS: LANGS,
    dict: D,
    t: t,
    apply: apply,
    get: function () { return cur; }
  };
})();
