export type UiLanguage = "tr" | "en" | "ku";

type Loc = { tr: string; en: string; ku: string };

const messages = {
  startLearning: { tr: "ÖĞRENMEYE BAŞLA", en: "START LEARNING", ku: "DEST BI FÊRBÛNÊ BIKE" },
  myCards: { tr: "Kartlarım", en: "My cards", ku: "Kartên min" },
  progress: { tr: "İlerleme", en: "Progress", ku: "Pêşveçûn" },
  search: { tr: "Ara", en: "Search", ku: "Lêgerîn" },
  toLearn: { tr: "ÖĞREN", en: "TO LEARN", ku: "FÊR BIBE" },
  practiced: { tr: "PRATİK", en: "PRACTICED", ku: "PRATÎK" },
  learned: { tr: "ÖĞRENİLDİ", en: "LEARNED", ku: "HAT FÊRKIRIN" },
  languages: { tr: "Diller", en: "Languages", ku: "Ziman" },
  native: { tr: "Ana dil", en: "Native", ku: "Zimanê dayikê" },
  target: { tr: "Hedef", en: "Target", ku: "Armanc" },
  languageSettings: { tr: "Dil ayarları…", en: "Language settings…", ku: "Mîhengên ziman…" },
  languageSettingsTitle: { tr: "Dil ayarları", en: "Language settings", ku: "Mîhengên ziman" },
  appLanguage: { tr: "Arayüz dili", en: "App language", ku: "Zimanê navrûyê" },
  yourNative: { tr: "Ana dilin (native)", en: "Your native language", ku: "Zimanê te yê dayikê" },
  yourTarget: { tr: "Hedef dil (öğrendiğin)", en: "Target language", ku: "Zimanê armancê (yê ku hîn dibî)" },
  save: { tr: "KAYDET", en: "SAVE", ku: "TOMAR BIKE" },
  saving: { tr: "KAYDEDİLİYOR…", en: "SAVING…", ku: "TÊ TOMARKIRIN…" },
  saved: { tr: "Kaydedildi", en: "Saved", ku: "Hat tomarkirin" },
  pwaUpdated: {
    tr: "Uygulama güncellendi",
    en: "App updated",
    ku: "Sepane hate nûkirin",
  },
  pwaUpdateNow: {
    tr: "UYGULAMAYI ŞİMDİ GÜNCELLE",
    en: "UPDATE APP NOW",
    ku: "SEPANÊ NIHA NÛ BIKE",
  },
  heroTr: {
    tr: "Harika bir şey inşa ediyorsun, kart kart!",
    en: "You're building something amazing, one card at a time!",
    ku: "Tu tiştekî ecêb ava dikî, kart bi kart!",
  },
  learning: { tr: "ÖĞRENME", en: "LEARNING", ku: "FÊRBÛN" },
  practice: { tr: "PRATİK", en: "PRACTICE", ku: "PRATÎK" },
  games: { tr: "OYUNLAR", en: "GAMES", ku: "LÎSTIK" },
  library: { tr: "KÜTÜPHANE", en: "LIBRARY", ku: "PIRTÛKXANE" },
  account: { tr: "HESAP", en: "ACCOUNT", ku: "HESAB" },
  addWord: { tr: "KELİME EKLE", en: "ADD WORD", ku: "PEYVÊ LEKE" },
  edit: { tr: "Düzenle", en: "Edit", ku: "Sererast bike" },
  refresh: { tr: "Sıfırla", en: "Refresh", ku: "Nû bike" },
  delete: { tr: "Sil", en: "Delete", ku: "Jê bibe" },
  noCards: { tr: "Kart bulunamadı.", en: "No cards found.", ku: "Kart nehatin dîtin." },
  yourWords: { tr: "Kelimelerin", en: "Your words", ku: "Peyvên te" },
  libraryLabel: { tr: "Kütüphane", en: "Library", ku: "Pirtûkxane" },
  noCardsYet: { tr: "Henüz kart yok", en: "No cards yet", ku: "Hêj kart tune" },
  noCardsHint: {
    tr: "İlk kelimeni eklediğinde burada görünecek.",
    en: "Your first word will appear here.",
    ku: "Gava tu yekem peyva xwe lêkî, li vir xuya dibe.",
  },
  addWordCta: { tr: "Kelime ekle", en: "Add word", ku: "Peyvê lêke" },
  english: { tr: "İngilizce", en: "English", ku: "Îngilîzî" },
  turkish: { tr: "Türkçe", en: "Turkish", ku: "Tirkî" },
  kurdish: { tr: "Kürtçe", en: "Kurdish", ku: "Kurdî" },
  examplePlaceholder: {
    tr: "Kullanım örneği",
    en: "Example of usage",
    ku: "Mînaka bikaranînê",
  },
  /** Target-word field ghost text — no language name in parentheses. */
  targetWordPlaceholder: {
    tr: "kelime veya ifade",
    en: "word or phrase",
    ku: "peyv an îfadé",
  },
  back: { tr: "Geri", en: "Back", ku: "Vegere" },
  selectAnswer: { tr: "CEVAP SEÇ", en: "SELECT ANSWER", ku: "BERSIVÊ HILBIJÊRE" },
  remaining: { tr: "Kalan mesaj", en: "Remaining messages", ku: "Peyamên mayî" },
  moreInfo: { tr: "daha fazla bilgi", en: "more info", ku: "zêdetir agahî" },
  correct: { tr: "doğru cevap", en: "correct answer", ku: "bersiva rast" },
  wrong: { tr: "yanlış cevap", en: "wrong answer", ku: "bersiva şaş" },
  createRoleplay: {
    tr: "Kendi roleplay'ini oluştur",
    en: "Create your own roleplay",
    ku: "Roleplaya xwe biafirîne",
  },
  change: { tr: "Değiştir", en: "Change", ku: "Biguhere" },
  yourReply: { tr: "Yanıtın…", en: "Your reply…", ku: "Bersiva te…" },
  askTutor: { tr: "Eğitmene sor…", en: "Ask your tutor…", ku: "Ji perwerdekarê bipirse…" },
  listenRepeat: { tr: "Dinle ve tekrar et", en: "Listen & repeat", ku: "Guhe bike û dubare bike" },
  typeOrSpeak: { tr: "yaz veya konuş", en: "type or speak", ku: "binivîse an biaxive" },
  youCanReply: { tr: "ŞUNLARI SÖYLEYEBİLİRSİN", en: "YOU CAN SAY", ku: "TU DIKARÎ VAN BIBÊJÎ" },

  nextWord: { tr: "Sonraki kelime →", en: "Next word →", ku: "Peyva din →" },
  dailyDone: { tr: "Günlük tamam!", en: "Daily done!", ku: "Ya rojane qediya!" },
  dailyDoneHint: {
    tr: "Yeni kartların veya zamanı gelen tekrarların olduğunda burada görünecek.",
    en: "New or due cards will show up here.",
    ku: "Gava kartên nû an dubareyên dema wan hatibin, li vir xuya dibin.",
  },
  learnQueueEmptyTitle: {
    tr: "Bu dilde çalışacak kart yok",
    en: "No cards to study in this language",
    ku: "Di vî zimanî de kartên xwendinê tune",
  },
  learnQueueEmptyHint: {
    tr: "Hedef dildeki kelimelerini ekle — sonra Öğrenmeye Başla ile devam et.",
    en: "Add words for your target language, then tap Start Learning again.",
    ku: "Peyvên zimanê armancê lêke — paşê dîsa Dest bi Fêrbûnê bike.",
  },
  addWordsCta: {
    tr: "Kelime ekle",
    en: "Add words",
    ku: "Peyvan lêke",
  },
  home: { tr: "Ana sayfa", en: "Home", ku: "Serûpel" },
  deleteConfirm: { tr: "Bu kart silinsin mi?", en: "Delete this card?", ku: "Ev kart were jêbirin?" },
  prev: { tr: "Önceki", en: "Prev", ku: "Berê" },
  next: { tr: "Sonraki", en: "Next", ku: "Pêş" },
  addWordsFirst: {
    tr: "Önce birkaç kelime ekle.",
    en: "Add a few words first.",
    ku: "Pêşî çend peyvan lêke.",
  },
  askIntro: {
    tr: "Kartların hakkında her şeyi sor — anlam, örnek veya dilbilgisi.",
    en: "Ask me anything about your cards — meanings, examples, or grammar.",
    ku: "Li ser kartên xwe her tiştî bipirse — wate, mînak an rêziman.",
  },
  youCanSay: { tr: "ŞUNLARI SÖYLEYEBİLİRSİN", en: "YOU CAN SAY", ku: "TU DIKARÎ VAN BIBÊJÎ" },
  speakListening: {
    tr: "Dinliyorum… konuşmaya başla",
    en: "Listening… start speaking",
    ku: "Ez guhdarî dikim… dest bi axaftinê bike",
  },
  speakTapMic: {
    tr: "Konuşmak için mikrofona dokun",
    en: "Tap the mic to speak",
    ku: "Ji bo axaftinê li mîkrofonê bitikîne",
  },
  voiceRecording: {
    tr: "Kayıt alınıyor… bitince ✓ ye bas",
    en: "Recording… tap ✓ when done",
    ku: "Tomar tê girtin… gava qediya ✓ bitikîne",
  },
  voiceCancel: { tr: "İptal", en: "Cancel", ku: "Betal bike" },
  voiceConfirm: { tr: "Onayla", en: "Confirm", ku: "Pesend bike" },
  voiceTranscribing: {
    tr: "Yazıya çevriliyor…",
    en: "Transcribing…",
    ku: "Vediguhezîne nivîsê…",
  },
  voiceMaxLength: {
    tr: "Maksimum süre doldu — gönderiliyor.",
    en: "Max length reached — sending.",
    ku: "Demê herî zêde qediya — tê şandin.",
  },
  voiceSpeakLonger: {
    tr: "Biraz daha konuş, sonra onayla.",
    en: "Speak a bit longer, then confirm.",
    ku: "Hinekî din biaxive, paşê pesend bike.",
  },
  speakMicUnsupported: {
    tr: "Bu tarayıcı ses kaydını desteklemiyor. Öneri cümlesine dokunabilirsin.",
    en: "This browser can't record audio. You can tap a suggestion instead.",
    ku: "Ev gerok tomarê dengê napejirîne. Temînekê bitikîne.",
  },
  speakTryAgain: { tr: "Tekrar dene", en: "Try again", ku: "Dîsa biceribîne" },
  correctShort: { tr: "Doğru!", en: "Correct!", ku: "Rast!" },
  speakClearer: {
    tr: "Ses anlaşılamadı — daha net söyle.",
    en: "Couldn't catch that — speak more clearly.",
    ku: "Deng nehat fêm kirin — zelaltir bibêje.",
  },
  remainingFreeTries: {
    tr: "Kalan ücretsiz deneme: {n}",
    en: "Remaining free tries: {n}",
    ku: "Ceribandinên belaş ên mayî: {n}",
  },
  pronListen: {
    tr: "Kelimeyi söyle, bitince ✓ ye bas",
    en: "Say the word, then tap ✓",
    ku: "Peyvê bibêje, paşê ✓ bitikîne",
  },
  pronNoTries: {
    tr: "Bugünkü ücretsiz telaffuz hakkın (10) bitti. Premium’da sınırsız.",
    en: "You're out of today's 10 free pronunciation tries. Premium is unlimited.",
    ku: "Îro 10 ceribandinên belaş ên bilêvkirinê qediyan. Li Premiumê sînor tune.",
  },
  pronMicUnsupported: {
    tr: "Bu tarayıcı ses kaydını / telaffuz kontrolünü desteklemiyor.",
    en: "This browser doesn't support recording for pronunciation checks.",
    ku: "Ev gerok tomarê dengê / kontrola bilêvkirinê napejirîne.",
  },
  pronScore: { tr: "TELAFFUZ SKORU", en: "PRONUNCIATION SCORE", ku: "PUANA BILÊVKIRINÊ" },
  pronHeard: { tr: "Duyulan:", en: "Heard:", ku: "Hat bihîstin:" },
  pronGreat: {
    tr: "Harika telaffuz!",
    en: "Great pronunciation!",
    ku: "Bilêvkirina ecêb!",
  },
  pronOk: {
    tr: "İyi — biraz daha pratik et.",
    en: "Good — practice a bit more.",
    ku: "Baş e — hinekî din pratîk bike.",
  },
  pronRetry: {
    tr: "Tekrar dene; yavaş ve net söyle.",
    en: "Try again; speak slowly and clearly.",
    ku: "Dîsa biceribîne; hêdî û zelal bibêje.",
  },

  speakNice: { tr: "Güzel!", en: "Nice!", ku: "Xweş!" },
  speakLoading: { tr: "Soru hazırlanıyor…", en: "Preparing question…", ku: "Pirs tê amadekirin…" },
  speakNext: { tr: "Sonraki soru", en: "Next question", ku: "Pirsa din" },

  translateHint: {
    tr: "Gerekirse eğitmenden çeviri iste — pratik için İngilizce devam eder.",
    en: "Ask the tutor to translate if needed — reply continues in English for practice.",
    ku: "Ger pêwîst be ji perwerdekarê wergerê bixwaze — ji bo pratîkê bi Îngilîzî berdewam dike.",
  },
  studyAgain: { tr: "TEKRAR ET", en: "STUDY AGAIN", ku: "DÎSA BIXWÎNE" },
  gotIt: { tr: "ÖĞRENDİM", en: "GOT IT", ku: "FÊR BÛM" },
  progressSaveFail: {
    tr: "İlerleme kaydedilemedi. Tekrar dene.",
    en: "Progress could not be saved. Try again.",
    ku: "Pêşveçûn nehat tomarkirin. Dîsa biceribîne.",
  },
  correctIs: { tr: "Doğru cevap:", en: "Correct answer:", ku: "Bersiva rast:" },
  duplicatedCard: { tr: "Bu kart zaten var.", en: "Duplicated card.", ku: "Ev kart jixwe heye." },
  editOriginal: { tr: "orijinali düzenle", en: "edit original", ku: "orîjînalê sererast bike" },
  useBrackets: { tr: "köşeli parantez kullan", en: "use brackets", ku: "kevanên goşeyî bi kar bîne" },
  resetProgress: { tr: "ilerlemeyi sıfırla", en: "reset progress", ku: "pêşveçûnê sifir bike" },
  loadingExamples: {
    tr: "Örnekler hazırlanıyor…",
    en: "Loading examples…",
    ku: "Mînak têne amadekirin…",
  },
  close: { tr: "Kapat", en: "Close", ku: "Bigire" },
  freeToLearnLimit: {
    tr: "Ücretsiz: Öğren’de aynı anda en fazla 20 kart. Pratik’e geçince yeniden ekleyebilirsin.",
    en: "Free: at most 20 cards in To Learn at once. Add more after they move to Practiced.",
    ku: "Belaş: di Fêr bibe de herî zêde 20 kart bi hev re. Piştî ku derbasî Pratîkê bûn, dîsa dikarî lêkî.",
  },
  freeToLearnLimitLong: {
    tr: "Öğren listesi dolu ({limit}). Birkaçını Pratik’e geçir veya Premium’a bak.",
    en: "To Learn is full ({limit}). Move some to Practiced, or see Premium.",
    ku: "Lîsteya Fêr bibe tijî ye ({limit}). Hinan bikeve Pratîkê, an Premiumê bibîne.",
  },
  freeToLearnLimitShort: {
    tr: "Öğren listesi dolu ({limit}).",
    en: "To Learn is full ({limit}).",
    ku: "Lîsteya Fêr bibe tijî ye ({limit}).",
  },
  loginWelcome: { tr: "Tekrar hoş geldin", en: "Welcome back", ku: "Bi xêr hatî dîsa" },
  loginHint: {
    tr: "Öğrenme alanına giriş yap.",
    en: "Sign in to your learning space.",
    ku: "Têkeve qada fêrbûnê.",
  },
  registerWelcome: { tr: "Hesap oluştur", en: "Create your account", ku: "Hesabê xwe biafirîne" },
  registerHint: {
    tr: "Kişisel kelime alanını kur.",
    en: "Set up your personal word space.",
    ku: "Qada peyvên xwe ya şexsî ava bike.",
  },
  email: { tr: "E-posta", en: "Email", ku: "E-name" },
  password: {
    tr: "Şifre (en az 6 karakter)",
    en: "Password (at least 6 characters)",
    ku: "Şîfre (herî kêm 6 tîp)",
  },
  signIn: { tr: "Giriş yap", en: "Sign in", ku: "Têkeve" },
  signingIn: { tr: "Giriş yapılıyor…", en: "Signing in…", ku: "Tê ketin…" },
  signUp: { tr: "Kayıt ol", en: "Sign up", ku: "Tomar bibe" },
  signingUp: {
    tr: "Hesap oluşturuluyor…",
    en: "Creating account…",
    ku: "Hesab tê afirandin…",
  },
  noAccount: { tr: "Hesabın yok mu?", en: "Don't have an account?", ku: "Hesabê te tune?" },
  hasAccount: {
    tr: "Zaten hesabın var mı?",
    en: "Already have an account?",
    ku: "Jixwe hesabê te heye?",
  },
  registerOk: {
    tr: "Kayıt başarılı. E-posta doğrulaması gerekiyorsa gelen kutunu kontrol et.",
    en: "Account created. Check your inbox if email confirmation is required.",
    ku: "Tomarbûn serkeftî bû. Ger pejirandina e-nameyê pêwîst be, sandûqa xwe kontrol bike.",
  },
  registerOkSignIn: {
    tr: "Hesap oluşturuldu. Şimdi e-posta ve şifrenle giriş yap.",
    en: "Account created. Sign in with your email and password.",
    ku: "Hesab hatine afirandin. Niha bi e-name û şîfreyê têkeve.",
  },
  orContinue: { tr: "veya", en: "or", ku: "an" },
  googleSignIn: { tr: "Google ile giriş yap", en: "Continue with Google", ku: "Bi Google têkeve" },
  googleSignUp: { tr: "Google ile kayıt ol", en: "Sign up with Google", ku: "Bi Google tomar bibe" },
  googleAuthSoon: {
    tr: "Google ile giriş yakında",
    en: "Google sign-in coming soon",
    ku: "Têketina Google di nêzîk de",
  },
  authFailed: {
    tr: "İşlem tamamlanamadı.",
    en: "Something went wrong.",
    ku: "Kar neqedî.",
  },

  // Shared UI
  options: { tr: "Seçenekler", en: "Options", ku: "Vebijêrk" },
  statistics: { tr: "İstatistikler", en: "Statistics", ku: "Statîstîk" },
  today: { tr: "Bugün", en: "Today", ku: "Îro" },
  submit: { tr: "Gönder", en: "Submit", ku: "Bişîne" },
  typeAgain: { tr: "Tekrar yaz", en: "Type again", ku: "Dîsa binivîse" },
  spellingCheck: { tr: "Yazım kontrolü", en: "Spelling check", ku: "Kontrola nivîsînê" },
  pronunciationCheck: {
    tr: "Telaffuz kontrolü",
    en: "Pronunciation check",
    ku: "Kontrola bilêvkirinê",
  },
  match: { tr: "Eşleştir", en: "Match", ku: "Hevber bike" },
  fill: { tr: "Doldur", en: "Fill", ku: "Tije bike" },
  fillMeaning: { tr: "Anlam", en: "Meaning", ku: "Wate" },
  fillHint: { tr: "İpucu", en: "Hint", ku: "Serişte" },
  fillCheck: { tr: "Kontrol et", en: "Check", ku: "Kontrol bike" },
  fillCorrect: { tr: "Doğru!", en: "Correct!", ku: "Rast e!" },
  fillWrong: { tr: "Tekrar dene", en: "Try again", ku: "Dîsa biceribîne" },
  fillAllDone: { tr: "Hepsi tamam!", en: "All done!", ku: "Hemû temam!" },
  fillLearned: { tr: "Öğrendin", en: "Learned", ku: "Fêr bûyî" },
  fillNewRoundHint: {
    tr: "Yeni turda başka son çalışılan kelimeler gelir.",
    en: "A new round pulls other recently studied words.",
    ku: "Di dora nû de peyvên din ên nû xwendî tên.",
  },
  fillTapHint: {
    tr: "Harfe dokun, slotu doldur. Yanlışsa geri almak için slota bas.",
    en: "Tap a letter to fill. Tap a slot to undo.",
    ku: "Ji bo tijekirinê li herfê bitikîne. Ji bo paşvekişandinê li qulikê bitikîne.",
  },
  fillEmptySlot: { tr: "Boş harf", en: "Empty letter", ku: "Herfa vala" },
  newRound: { tr: "Yeni tur", en: "New round", ku: "Dora nû" },
  allMatched: { tr: "Hepsi eşleşti!", en: "All matched!", ku: "Hemû hatin hevberkirin!" },
  playAgain: { tr: "Tekrar oyna", en: "Play again", ku: "Dîsa bilîze" },
  matchDoneHint: {
    tr: "Tüm çiftleri buldun. Yeni tur için hazır mısın?",
    en: "You found every pair. Ready for another round?",
    ku: "Te hemû cot dîtin. Ji bo dora din amade yî?",
  },
  matchHint: {
    tr: "Kelimeyi çevirisiyle eşleştir.",
    en: "Match each word with its translation.",
    ku: "Her peyvê bi wergera wê hevber bike.",
  },
  translating: { tr: "Çeviriliyor…", en: "Translating…", ku: "Tê wergerandin…" },
  noTranslation: {
    tr: "Çeviri bulunamadı.",
    en: "No translation.",
    ku: "Werger nehat dîtin.",
  },
  importingDuo: {
    tr: "DuoCards listesi yükleniyor…",
    en: "Importing DuoCards list…",
    ku: "Lîsteya DuoCards tê barkirin…",
  },
  retry: { tr: "Tekrar dene", en: "Retry", ku: "Dîsa biceribîne" },
  tryAgain: { tr: "Tekrar dene", en: "Try again", ku: "Dîsa biceribîne" },
  aiNoAnswer: {
    tr: "AI yanıt veremedi.",
    en: "AI could not answer.",
    ku: "AI nikarî bersiv bide.",
  },
  meaningFailed: {
    tr: "Anlam alınamadı.",
    en: "Could not look up meaning.",
    ku: "Wate nehat girtin.",
  },
  cardUpdateFailed: {
    tr: "Kart güncellenemedi.",
    en: "Card could not be updated.",
    ku: "Kart nehat nûkirin.",
  },
  examplesRetry: {
    tr: "Örnek cümleler gelmedi, tekrar dene (çeviri ikonu).",
    en: "No example sentences returned — tap the translate icon again.",
    ku: "Hevokên mînak nehatin — dîsa li îkona wergerê bitikîne.",
  },
  examplesMissing: {
    tr: "Örnek cümleler gelmedi.",
    en: "No example sentences returned.",
    ku: "Hevokên mînak nehatin.",
  },
  examplesFailed: {
    tr: "Örnek cümleler alınamadı.",
    en: "Could not load examples.",
    ku: "Mînak nehatin barkirin.",
  },
  progressResetFailed: {
    tr: "İlerleme sıfırlanamadı.",
    en: "Progress could not be reset.",
    ku: "Pêşveçûn nehat sifirkirin.",
  },
  signInToAdd: {
    tr: "Kart eklemek için giriş yapmalısın.",
    en: "Sign in before adding a card.",
    ku: "Ji bo lêkirina kartê divê tu têkevî.",
  },
  wordAlreadyInCards: {
    tr: "Bu kelime zaten kartlarında bulunuyor.",
    en: "This word is already in your cards.",
    ku: "Ev peyv jixwe di kartên te de heye.",
  },
  cardCreateFailed: {
    tr: "Kart oluşturulamadı.",
    en: "Card could not be created.",
    ku: "Kart nehat afirandin.",
  },
  dictionaryFailed: {
    tr: "Sözlük yüklenemedi.",
    en: "Dictionary failed.",
    ku: "Ferheng nehat barkirin.",
  },
  networkRetry: {
    tr: "Bağlantı hatası. Tekrar dene.",
    en: "Network error. Try again.",
    ku: "Çewtiya girêdanê. Dîsa biceribîne.",
  },
  dictionaryPreparing: {
    tr: "Sözlük hazırlanıyor…",
    en: "Preparing dictionary…",
    ku: "Ferheng tê amadekirin…",
  },
  structure: { tr: "Yapı:", en: "Structure:", ku: "Avahî:" },
  dictionaryIncomplete: {
    tr: "Tam sözlük girişi alınamadı.",
    en: "Full dictionary entry was not ready.",
    ku: "Têketina ferhengê ya temam amade nebû.",
  },
  ttsKuUnsupported: {
    tr: "Bu cihazda Kürtçe sesli okuma yok. Metni okuyabilirsin.",
    en: "This device has no Kurdish voice. You can still read the text.",
    ku: "Li ser vê amûrê dengê Kurdî tune. Tu dîsa dikarî nivîsê bixwînî.",
  },
  heroGoalMet: {
    tr: "Bugünkü ateş hedefini tamamladın!",
    en: "You hit today's fire goal!",
    ku: "Tu îro armanca agirê temam kir!",
  },
  returnsInMinutes: {
    tr: "{n} dk sonra geri gelir",
    en: "returns in {n} minute(s)",
    ku: "piştî {n} xulekan vedigere",
  },
  returnsInHours: {
    tr: "{n} saat sonra geri gelir",
    en: "returns in {n} hour(s)",
    ku: "piştî {n} saetan vedigere",
  },
  returnsInDays: {
    tr: "{n} gün sonra geri gelir",
    en: "returns in {n} day(s)",
    ku: "piştî {n} rojan vedigere",
  },
  returnsInMonths: {
    tr: "{n} ay sonra geri gelir",
    en: "returns in {n} month(s)",
    ku: "piştî {n} mehan vedigere",
  },

  // Voice record
  micAccessDenied: {
    tr: "Mikrofona erişilemedi. Tarayıcı iznini kontrol et.",
    en: "Could not access the microphone. Check browser permission.",
    ku: "Gihîştina mîkrofonê nehat. Destûra gerokê kontrol bike.",
  },
  noSpeechDetected: {
    tr: "Ses algılanamadı. Tekrar dene.",
    en: "No speech detected. Try again.",
    ku: "Axaftin nehat dîtin. Dîsa biceribîne.",
  },
  speechToTextFailed: {
    tr: "Ses yazıya çevrilemedi. Tekrar dene.",
    en: "Could not turn speech into text. Try again.",
    ku: "Deng nehat guhestin nivîsê. Dîsa biceribîne.",
  },

  // Profile
  profile: { tr: "Profil", en: "Profile", ku: "Profîl" },
  loading: { tr: "Yükleniyor…", en: "Loading…", ku: "Tê barkirin…" },
  planDot: { tr: "plan ·", en: "plan ·", ku: "plan ·" },
  inProgress: { tr: "öğreniliyor", en: "in progress", ku: "tê fêrkirin" },
  installFailed: {
    tr: "Yükleme başlatılamadı.",
    en: "Could not start install.",
    ku: "Barkirin dest pê nekir.",
  },
  installApp: { tr: "Uygulamayı yükle", en: "Install app", ku: "Sepanê barkêş bike" },
  privacyFirst: { tr: "Gizlilik öncelikli", en: "Privacy first", ku: "Nepenî pêşî" },
  privacyCardsHint: {
    tr: "Kartların yalnızca hesabına ait.",
    en: "Your cards belong only to your account.",
    ku: "Kartên te tenê yên hesabê te ne.",
  },
  learningSettings: { tr: "Öğrenme ayarları", en: "Learning settings", ku: "Mîhengên fêrbûnê" },
  level: { tr: "Seviye", en: "Level", ku: "Ast" },

  // Streak
  dailyStreak: { tr: "Günlük streak", en: "Daily streak", ku: "Zincîra rojane" },
  dayStreak: { tr: "günlük streak", en: "day streak", ku: "zincîra rojane" },
  todaysFires: { tr: "Bugünkü ateş", en: "Today's fires", ku: "Agirên îro" },
  freePlan: { tr: "Ücretsiz plan", en: "Free plan", ku: "Plana belaş" },
  premiumUnlimited: {
    tr: "Premium — sınırsız",
    en: "Premium — unlimited",
    ku: "Premium — bê sînor",
  },
  profilePremiumHint: {
    tr: "Sınırsız kart · ateş streak’i açık",
    en: "Unlimited cards · fire streak on",
    ku: "Kartên bê sînor · zincîra agirê vekirî",
  },
  profileFreeHint: {
    tr: "Ücretsiz: Öğren’de max 20 kart · Kurmanji ses haftalık/aylık sınırlı",
    en: "Free: max 20 in To Learn · limited weekly/monthly Kurmanji audio",
    ku: "Belaş: max 20 di Fêr bibe · dengê Kurmancî yê sînordar",
  },
  installHintManual: {
    tr: "Chrome menüsünden ‘Uygulamayı yükle / Install app’ seç. (iPhone: Paylaş → Ana Ekrana Ekle)",
    en: "Use Chrome menu → Install app. (iPhone: Share → Add to Home Screen)",
    ku: "Ji menuya Chrome ‘Install app’ hilbijêre. (iPhone: Share → Add to Home Screen)",
  },
  installShortcutReady: {
    tr: "Ana ekrana kısayol — çevrimdışı hazır",
    en: "Home-screen shortcut — offline ready",
    ku: "Kurterêya serûpelê — offline amade",
  },
  installFromBrowser: {
    tr: "Tarayıcıdan yükle / Ana Ekrana Ekle",
    en: "Install from browser / Add to Home Screen",
    ku: "Ji gerokê barkêş bike / Li serûpelê lêke",
  },
  streakGoalDone: {
    tr: "Bugünkü hedefini tamamladın — streak güvende!",
    en: "Daily goal done — streak is safe!",
    ku: "Armanca îro qediya — zincîr ewle ye!",
  },
  streakReviewHint: {
    tr: "Streak’i korumak için bugün {n} kart gözden geçir.",
    en: "Review {n} cards today to keep your streak.",
    ku: "Ji bo parastina zincîrê îro {n} kartan binêre.",
  },
  freePlanDetail: {
    tr: 'Toplam kart sınırsız. Aynı anda “Öğren”de en fazla {limit} kart (şimdi {now}/{limit}). Pratik’e geçince yeniden ekleyebilirsin. Premium’da limit yok.',
    en: "Unlimited total cards. At most {limit} in To Learn at once (now {now}/{limit}). Move them to Practiced to add more. Premium is unlimited.",
    ku: 'Kartên giştî bê sînor. Di "Fêr bibe" de herî zêde {limit} kart (niha {now}/{limit}). Wan bikevin Pratîkê û dîsa lêke. Premium bê sînor e.',
  },
  premiumDetail: {
    tr: "Kart limiti yok. Ateş ve streak aynı şekilde ilerler.",
    en: "No card limits. Fires and streak still track your daily practice.",
    ku: "Sînorê kartan tune. Agir û zincîr her wekî xwe diçin.",
  },

  // Stats panel
  addedLabel: { tr: "Eklenen:", en: "Added:", ku: "Hat lêkirin:" },
  checkedLabel: { tr: "Kontrol:", en: "Checked:", ku: "Kontrol:" },
  totalXp: { tr: "Toplam XP:", en: "Total XP:", ku: "XP ya giştî:" },
  currentDailyStreak: {
    tr: "Günlük seri:",
    en: "Current daily streak:",
    ku: "Zincîra rojane ya niha:",
  },

  // Learn options
  filterAll: { tr: "Tümü", en: "All", ku: "Hemû" },
  filterNew: { tr: "Yeni", en: "New", ku: "Nû" },
  filterLearning: { tr: "Öğreniliyor", en: "Learning", ku: "Tê fêrkirin" },
  filterLearned: { tr: "Öğrenildi", en: "Learned", ku: "Hat fêrkirin" },
  filter: { tr: "Filtre", en: "Filter", ku: "Parzûn" },
  undo: { tr: "Geri al", en: "Undo", ku: "Vegerîne" },
  sound: { tr: "Ses", en: "Sound", ku: "Deng" },
  voices: { tr: "Sesler", en: "Voices", ku: "Deng" },
  tapToPreview: { tr: "Dokun, önizle", en: "Tap to preview", ku: "Bitikîne, pêşdîtin" },
  slowAudio: { tr: "Yavaş ses", en: "Slow audio", ku: "Dengê hêdî" },
  pronunciation: { tr: "Telaffuz", en: "Pronunciation", ku: "Bilêvkirin" },
  images: { tr: "Görseller", en: "Images", ku: "Wêne" },
  exercises: { tr: "Alıştırmalar", en: "Exercises", ku: "Rahênan" },
  help: { tr: "Yardım", en: "Help", ku: "Alîkarî" },
  cardAudioNeuralHint: {
    tr: "Kart sesi Edge neural erkek sestir. Windows/OS sesleri kullanılmaz.",
    en: "Card audio uses Edge neural male voices. OS voices are not used.",
    ku: "Dengê kartê dengê mêrê Edge neural e. Dengên OS nayên bikaranîn.",
  },
  kuVoiceTitle: {
    tr: "Kürtçe ses karakteri",
    en: "Kurdish voice character",
    ku: "Karaktera dengê Kurdî",
  },
  kuVoiceHint: {
    tr: "Öğrenme dilin Kürtçe iken bu ses kullanılır. Dokunarak önizle.",
    en: "Used when your study language is Kurdish. Tap to preview.",
    ku: "Gava zimanê fêrbûnê Kurdî be ev deng tê bikaranîn. Bitikîne û bibihîze.",
  },
  dictionaryEyebrow: {
    tr: "SÖZLÜK",
    en: "DICTIONARY",
    ku: "FERHENG",
  },
  meaningLabel: { tr: "Anlam", en: "Meaning", ku: "Wate" },
  synonymsLabel: { tr: "Eşanlamlılar", en: "Synonyms", ku: "Hevwate" },
  howToUseLabel: {
    tr: "Nasıl kullanılır",
    en: "How to use",
    ku: "Çawa tê bikaranîn",
  },
  examplesLabel: {
    tr: "Kullanım örnekleri",
    en: "Examples of usage",
    ku: "Mînakên bikaranînê",
  },
  reportWord: {
    tr: "Bu maddeyi bildir",
    en: "Report this entry",
    ku: "Vê madeyê ragihîne",
  },
  premiumUpsellTitle: {
    tr: "Ücretsiz hakkınız doldu",
    en: "Your free allowance is used up",
    ku: "Mafê te yê belaş qediya",
  },
  premiumQuotaBody: {
    tr: "Ücretsiz Kurmanji ses hakkın bitti (haftalık veya aylık limit). Premium ile kesintisiz ses ve öncelikli destek.",
    en: "Your free Kurmanji audio allowance is used up (weekly or monthly). Premium unlocks uninterrupted audio.",
    ku: "Mafê dengê Kurmancî yê belaş qediya (hefte/meh). Bi Premium dengê bê navber.",
  },
  premiumPlansTitle: {
    tr: "Planlar",
    en: "Plans",
    ku: "Plan",
  },
  premiumPlansHint: {
    tr: "Ödeme yakında; şimdilik Premium talebi bırakabilirsin.",
    en: "Payments coming soon — you can request Premium for now.",
    ku: "Dravdan di nêzîk de — niha dikarî Premium bixwazî.",
  },
  premiumGoCta: {
    tr: "Premium’a geç",
    en: "Go Premium",
    ku: "Here Premium",
  },
  premiumPaymentSoon: {
    tr: "Kart / Google Play ödemesi yarın hazırlanacak — şimdilik talep yaz.",
    en: "Card / Play billing ships soon — request Premium for now.",
    ku: "Dravdana kartê di nêzîk de — niha daxwazê binivîse.",
  },
  planFreeCards: {
    tr: "Öğren listesinde aynı anda en fazla {limit} kart",
    en: "At most {limit} cards in To Learn at once",
    ku: "Di Fêr bibe de herî zêde {limit} kart",
  },
  planFreeKu: {
    tr: "Kurmanji ses: haftada {week} / ayda {month} (API koruması)",
    en: "Kurmanji audio: {week}/week · {month}/month (API guard)",
    ku: "Dengê Kurmancî: {week}/hefte · {month}/meh",
  },
  premiumUpsellBody: {
    tr: "Premium ile öğrenme deneyimini sınır olmadan sürdürebilirsin.",
    en: "Keep learning without limits with Premium.",
    ku: "Bi Premium fêrbûnê bê sînor bidomîne.",
  },
  premiumIncludes: {
    tr: "Premium ile",
    en: "With Premium",
    ku: "Bi Premium",
  },
  premiumBulletVoice: {
    tr: "Daha yüksek ses / API kotası",
    en: "Higher speech / API allowance",
    ku: "Kotaya deng / API ya bilindtir",
  },
  premiumBulletCards: {
    tr: "Öğren kuyruğunda kart limiti yok",
    en: "No To Learn card queue limit",
    ku: "Di rêza Fêr bibe de sînorê kartan tune",
  },
  premiumBulletSupport: {
    tr: "Öncelikli destek hattı",
    en: "Priority support channel",
    ku: "Xeta piştgiriya pêşîn",
  },
  premiumUpsellFootnote: {
    tr: "İsteğini uygulamadan yaz; biz arka planda alıyoruz — aynı gün dönüş.",
    en: "Write your request in the app; we receive it in the background — same-day reply.",
    ku: "Daxwaza xwe di sepanê de binivîse; em li paşê distînin — bersiva heman rojê.",
  },
  premiumRequestCta: {
    tr: "Premium talebi yaz",
    en: "Write a Premium request",
    ku: "Daxwaza Premium binivîse",
  },
  supportSubmit: {
    tr: "Gönder",
    en: "Send",
    ku: "Bişîne",
  },
  supportSending: {
    tr: "Gönderiliyor…",
    en: "Sending…",
    ku: "Tê şandin…",
  },
  supportSendFailed: {
    tr: "Mesaj iletilemedi. Biraz sonra tekrar dene.",
    en: "Could not deliver the message. Try again shortly.",
    ku: "Peyam nehat gihandin. Piçekî şûnda dîsa biceribîne.",
  },
  supportSentTitle: {
    tr: "Mesajın bize ulaştı",
    en: "Your message reached us",
    ku: "Peyama te gihîşt me",
  },
  supportSentBody: {
    tr: "Teşekkürler. En kısa sürede dönüş yapacağız.",
    en: "Thank you. We’ll get back to you as soon as we can.",
    ku: "Spas. Em ê di demeke kin de bersiv bidin.",
  },
  supportClose: {
    tr: "Tamam",
    en: "Done",
    ku: "Baş e",
  },
  supportEyebrow: {
    tr: "DESTEK",
    en: "SUPPORT",
    ku: "PIŞTGIRÎ",
  },
  supportTitle: {
    tr: "Şikayet, öneri veya istek",
    en: "Complaint, suggestion, or request",
    ku: "Gazind, pêşniyar an daxwaz",
  },
  supportSubtitle: {
    tr: "Yanlış tanım, eksik örnek veya bir isteğin varsa nazikçe yaz — doğrudan bize ulaşır.",
    en: "Wrong definition, missing example, or a request — write carefully and it reaches us directly.",
    ku: "Pênaseya şaş, mînaka kêm an daxwazek — bi rêkûpêk binivîse, rasterast digihê me.",
  },
  supportAboutWord: {
    tr: "İlgili kelime",
    en: "About this word",
    ku: "Der barê vê peyvê",
  },
  supportKindWrong: {
    tr: "Yanlış tanım",
    en: "Wrong definition",
    ku: "Pênaseya şaş",
  },
  supportKindComplaint: {
    tr: "Şikayet",
    en: "Complaint",
    ku: "Gazind",
  },
  supportKindSuggestion: {
    tr: "Öneri",
    en: "Suggestion",
    ku: "Pêşniyar",
  },
  supportKindRequest: {
    tr: "İstek",
    en: "Request",
    ku: "Daxwaz",
  },
  supportMessage: {
    tr: "Mesajın",
    en: "Your message",
    ku: "Peyama te",
  },
  supportPlaceholder: {
    tr: "Ne yanlış / ne öneriyorsun? Kısa ve net yazman yeterli.",
    en: "What’s wrong or what do you suggest? Short and clear is enough.",
    ku: "Çi şaş e an tu çi pêşniyar dikî? Kurt û zelal bes e.",
  },
  supportEmptyFallback: {
    tr: "(Mesaj boş bırakıldı)",
    en: "(Empty message)",
    ku: "(Peyam vala ma)",
  },
  supportFootnote: {
    tr: "Mesajın uygulamada kalır; arka planda destek ekibine iletilir. Numara veya e-posta gösterilmez.",
    en: "Your note stays in the app; it’s forwarded to support in the background. No phone or email is shown.",
    ku: "Peyama te di sepanê de dimîne; li paşê digihê piştgiriyê. Hejmar an e-name nayê nîşandan.",
  },
  supportOpenFromProfile: {
    tr: "Şikayet / öneri / istek",
    en: "Complaint / suggestion / request",
    ku: "Gazind / pêşniyar / daxwaz",
  },
  supportOpenHint: {
    tr: "Formu doldur, gönder — biz alırız",
    en: "Fill the form and send — we receive it",
    ku: "Formê dagire û bişîne — em distînin",
  },
  learnHelpSwipe: {
    tr: "Sağa kaydır: öğrendim. Sola kaydır: tekrar et. Karta dokunarak çevir. Hoparlör ile dinle. Undo son kaydırmayı geri alır.",
    en: "Swipe right: got it. Swipe left: study again. Tap card to flip. Use the speaker to listen. Undo reverses the last swipe.",
    ku: "Ber bi rastê bikişîne: fêr bûm. Ber bi çepê: dîsa bixwîne. Li kartê bitikîne û bizivirîne. Bi hoparlôrê guhê bike. Undo kişandina dawî vedigerîne.",
  },

  // Match extras
  matchNewRoundHint: {
    tr: "Yeni turda başka son çalışılan kelimeler gelir.",
    en: "A new round pulls other recently studied words.",
    ku: "Di dora nû de peyvên din ên nû xwendî tên.",
  },
  matchTapHint: {
    tr: "Kelimeye dokun (seslenir), sonra anlamına.",
    en: "Tap a word (it speaks), then its meaning.",
    ku: "Li peyvê bitikîne (deng dide), paşê li wateya wê.",
  },

  // Learning / translate quota
  translateQuota: {
    tr: "Günlük ücretsiz çeviri kotası doldu. Sınırsız çeviri için Pro moda geç.",
    en: "Daily free translation quota reached. Upgrade to Pro for unlimited translations.",
    ku: "Kotaya wergera belaş a rojane qediya. Ji bo wergera bê sînor derbasî Pro bibe.",
  },

  // Card editor dictionary chrome
  meaningColon: { tr: "Anlam:", en: "Meaning:", ku: "Wate:" },
  synonymsColon: { tr: "Eş anlamlar:", en: "Synonyms:", ku: "Hevwate:" },
  examplesOfUsage: {
    tr: "Kullanım Örnekleri",
    en: "Examples of Usage",
    ku: "Mînakên bikaranînê",
  },
  features: { tr: "Özellikler", en: "Features", ku: "Taybetmendî" },
  typeColon: { tr: "Tür:", en: "Type:", ku: "Cure:" },
  commonUsageColon: {
    tr: "Yaygın Kullanım:",
    en: "Common usage:",
    ku: "Bikaranîna gelemperî:",
  },
  pronunciationColon: {
    tr: "Telaffuz:",
    en: "Pronunciation:",
    ku: "Bilêvkirin:",
  },
  aiDictionaryDetails: {
    tr: "AI destekli sözlük içeriği",
    en: "AI generated dictionary details",
    ku: "Naveroka ferhengê ya AI",
  },
  meaningOfWord: {
    tr: '"{w}" Kelimesinin Anlamı ve Kullanımı',
    en: 'Understanding "{w}"',
    ku: 'Wate û bikaranîna "{w}"',
  },
  howToUseWord: {
    tr: '"{w}" Nasıl Kullanılır',
    en: 'How to Use "{w}"',
    ku: '"{w}" çawa tê bikaranîn',
  },

  // Import / duo
  cardsImported: {
    tr: "{n} kart eklendi",
    en: "{n} cards added",
    ku: "{n} kart hatin lêkirin",
  },
  cardsAlreadyThere: {
    tr: " ({n} zaten vardı)",
    en: " ({n} already there)",
    ku: " ({n} jixwe hebûn)",
  },
  cardsSkipped: {
    tr: " ({n} atlandı)",
    en: " ({n} skipped)",
    ku: " ({n} hatin derbaskirin)",
  },

  // Roleplay UI
  roleplayStartFailed: {
    tr: "Roleplay başlatılamadı.",
    en: "Could not start roleplay.",
    ku: "Roleplay dest pê nekir.",
  },
  customRoleplay: { tr: "Özel roleplay", en: "Custom roleplay", ku: "Roleplaya taybet" },
  aiNoReply: {
    tr: "AI yanıt vermedi.",
    en: "AI did not reply.",
    ku: "AI bersiv neda.",
  },
  yourRoleplay: { tr: "Kendi roleplay’in", en: "Your roleplay", ku: "Roleplaya te" },
  titleOptional: {
    tr: "Başlık (isteğe bağlı)",
    en: "Title (optional)",
    ku: "Sernav (bijarte)",
  },
  roleplayTitlePlaceholder: {
    tr: "ör. Cleopatra, Sherlock…",
    en: "e.g. Cleopatra, Sherlock…",
    ku: "mînak Cleopatra, Sherlock…",
  },
  whoWhatScene: {
    tr: "Kim / hangi sahne?",
    en: "Who / what scene?",
    ku: "Kî / kîjan dîmen?",
  },
  startScene: { tr: "Sahneyi başlat", en: "Start scene", ku: "Dîmenê dest pê bike" },
  typing: { tr: "Yazıyor", en: "Typing", ku: "Dinivîse" },
  roleplayCustomHint: {
    tr: "Kimle konuşacağını yaz — Napolyon derinliği kadar detaylı olsun.",
    en: "Describe who you'll talk to — as deep as Napoleon immersion.",
    ku: "Binivîse tu dê bi kê re biaxivî — wek kûrbûna Napoleonê.",
  },
  roleplayBriefPlaceholder: {
    tr: "ör. Sen Cleopatra’sın. İskenderiye’de, Roma siyaseti ve Nil ticareti hakkında derin konuş…",
    en: "e.g. You are Cleopatra in Alexandria — deep talk on Rome, Nile trade, intrigue…",
    ku: "mînak Tu Cleopatra yî li Îskenderiyê — li ser Romayê, bazirganiya Nîlê…",
  },

  // Library
  videoNotFound: { tr: "Video bulunamadı.", en: "Video not found.", ku: "Vîdyo nehat dîtin." },
  video: { tr: "Video", en: "Video", ku: "Vîdyo" },
  articleNotFound: {
    tr: "Makale bulunamadı.",
    en: "Article not found.",
    ku: "Gotar nehat dîtin.",
  },
  article: { tr: "Makale", en: "Article", ku: "Gotar" },
  openArticle: { tr: "Makaleyi aç", en: "Open article", ku: "Gotarê veke" },
  courseNotFound: {
    tr: "Kurs bulunamadı.",
    en: "Course not found.",
    ku: "Kurs nehat dîtin.",
  },
  course: { tr: "Kurs", en: "Course", ku: "Kurs" },
  videos: { tr: "Videolar", en: "Videos", ku: "Vîdyo" },
  articles: { tr: "Makaleler", en: "Articles", ku: "Gotar" },
  cardSet: { tr: "Kart seti", en: "Card set", ku: "Seta kartan" },
  words: { tr: "kelime", en: "words", ku: "peyv" },
  mySet: { tr: "Kart setim", en: "My set", ku: "Seta min" },
  signInRequired: { tr: "Oturum gerekli.", en: "Sign in required.", ku: "Divê tu têkevî." },
  setAlreadyInCards: {
    tr: "Bu set zaten kartlarında.",
    en: "This set is already in your cards.",
    ku: "Ev set jixwe di kartên te de heye.",
  },
  setNotFound: { tr: "Set bulunamadı.", en: "Set not found.", ku: "Set nehat dîtin." },
  importing: { tr: "Ekleniyor…", en: "Importing…", ku: "Tê lêkirin…" },
  addToMyCards: { tr: "Kartlarıma ekle", en: "Add to my cards", ku: "Li kartên min lêke" },
  invalidYoutube: {
    tr: "Geçerli bir YouTube linki veya ID gir.",
    en: "Enter a valid YouTube link or ID.",
    ku: "Lînka an IDya YouTube ya derbasdar binivîse.",
  },
  myVideo: { tr: "Benim videom", en: "My video", ku: "Vîdyoya min" },
  invalidArticleUrl: {
    tr: "Geçerli bir makale linki gir.",
    en: "Enter a valid article URL.",
    ku: "Lînka gotarê ya derbasdar binivîse.",
  },
  httpOnly: {
    tr: "Sadece http/https linkleri.",
    en: "Only http/https links.",
    ku: "Tenê lînkên http/https.",
  },
  createOrImport: {
    tr: "Oluştur veya içe aktar",
    en: "Create or import",
    ku: "Biafirîne an têxe",
  },
  addWordCard: {
    tr: "Kelime / kart ekle",
    en: "Add a word / card",
    ku: "Peyv / kart lêke",
  },
  manuallyOrAi: {
    tr: "Elle veya AI destekli",
    en: "Manually or with AI",
    ku: "Bi destan an bi AI",
  },
  newCardSet: { tr: "Yeni kart seti", en: "New card set", ku: "Seta kartan a nû" },
  createEmptyDeck: {
    tr: "Boş bir deck oluştur",
    en: "Create an empty deck",
    ku: "Dekekî vala biafirîne",
  },
  addYoutubeVideo: {
    tr: "YouTube videosu ekle",
    en: "Add YouTube video",
    ku: "Vîdyoya YouTube lêke",
  },
  freeYoutubeLink: {
    tr: "Ücretsiz YouTube linki",
    en: "Free YouTube link",
    ku: "Lînka YouTube ya belaş",
  },
  addArticleLink: {
    tr: "Makale linki ekle",
    en: "Add article link",
    ku: "Lînka gotarê lêke",
  },
  freeWebArticle: {
    tr: "Ücretsiz web makalesi",
    en: "Free web article",
    ku: "Gotara webê ya belaş",
  },
  importDuoList: {
    tr: "DuoCards listesini içe aktar",
    en: "Import DuoCards list",
    ku: "Lîsteya DuoCards têxe",
  },
  seedWordPack: {
    tr: "Hazır kelime paketi",
    en: "Seed word pack",
    ku: "Pakêta peyvan a amade",
  },
  addVideo: { tr: "Video ekle", en: "Add video", ku: "Vîdyoyê lêke" },
  addArticle: { tr: "Makale ekle", en: "Add article", ku: "Gotarê lêke" },
  createSet: { tr: "Set oluştur", en: "Create set", ku: "Setê biafirîne" },
  setName: { tr: "Set adı", en: "Set name", ku: "Navê setê" },
  egTravel: { tr: "Örn. Seyahat", en: "e.g. Travel", ku: "mînak Ger" },
  creating: { tr: "Oluşturuluyor…", en: "Creating…", ku: "Tê afirandin…" },
  create: { tr: "Oluştur", en: "Create", ku: "Biafirîne" },
  title: { tr: "Başlık", en: "Title", ku: "Sernav" },
  optional: { tr: "İsteğe bağlı", en: "Optional", ku: "Bijarte" },
  articleUrl: { tr: "Makale URL", en: "Article URL", ku: "URLya gotarê" },
  courses: { tr: "Kurslar", en: "Courses", ku: "Kurs" },
  setsOfCards: { tr: "Kart setleri", en: "Sets of cards", ku: "Setên kartan" },
  librarySearchPlaceholder: {
    tr: "Videolar, makaleler, setler…",
    en: "Videos, articles, sets…",
    ku: "Vîdyo, gotar, set…",
  },
  lastOpened: { tr: "Son açılanlar", en: "Last opened", ku: "Yên dawî vebûyî" },
  addPlus: { tr: "+ Ekle", en: "+ Add", ku: "+ Lêke" },
  cardsCount: { tr: "kart", en: "cards", ku: "kart" },
  createOrImportAi: {
    tr: "Elle, veya AI ile üret",
    en: "Manually, or generate with",
    ku: "Bi destan, an bi AI çêke",
  },

  // Practice mode blurbs
  practiceAsk: {
    tr: "Her şeyi eğitmene sor",
    en: "Ask tutor about anything",
    ku: "Her tiştî ji perwerdekarê bipirse",
  },
  practiceSpeak: {
    tr: "Konuşma pratiği yap",
    en: "Practice speaking without fear",
    ku: "Pratîka axaftinê bike",
  },
  practiceListen: {
    tr: "Kartlarını tekrar tekrar dinle",
    en: "Hear your cards on repeat",
    ku: "Kartên xwe dubare dubare guhê bike",
  },
  practiceTest: {
    tr: "Boşlukları doldur",
    en: "Fill in the blanks",
    ku: "Cihên vala tijî bike",
  },
  practiceComprehension: {
    tr: "Kartlarınla hikâyeler",
    en: "Stories with your cards",
    ku: "Çîrokên bi kartên te",
  },
  practiceRoleplay: {
    tr: "Gerçek hayat senaryoları",
    en: "Practice in real-life scenarios",
    ku: "Senaryoyên jiyana rastîn",
  },
  practiceMatch: {
    tr: "Kelimeleri anlamlarıyla eşleştir",
    en: "Match words with meanings",
    ku: "Peyvan bi wateyên wan hevber bike",
  },
  practiceFill: {
    tr: "Anlamdan kelimeyi harf harf tamamla",
    en: "Complete the word letter by letter from its meaning",
    ku: "Ji wateyê peyvê herf bi herf temam bike",
  },
  practiceMistakes: {
    tr: "Zorlandığın kelimeleri tekrar et",
    en: "Review your weak spots",
    ku: "Peyvên dijwar dubare bike",
  },
  practiceSentenceBuilder: {
    tr: "Doğal cümleler kur",
    en: "Build natural sentences",
    ku: "Hevokên xwezayî ava bike",
  },

  // Roleplay scenario titles
  rpHotel: { tr: "Otel", en: "Hotel", ku: "Otel" },
  rpTaxi: { tr: "Taksi çağırma", en: "Ordering a taxi", ku: "Gazîkirina taksiyê" },
  rpRestaurant: { tr: "Restoran", en: "Restaurant", ku: "Restoran" },
  rpDoctor: { tr: "Doktor ziyareti", en: "Doctor's Visit", ku: "Serdana bijîşk" },
  rpTravel: { tr: "Seyahat acentesi", en: "Travel agency", ku: "Ajansa gerê" },
  rpShopping: { tr: "Alışveriş", en: "Shopping", ku: "Kirîn" },
  rpInterview: { tr: "İş görüşmesi", en: "Job interview", ku: "Hevdîtina kar" },
  rpEmergency: { tr: "Acil durum", en: "Emergency situation", ku: "Rewşa acîl" },
  rpDaily: { tr: "Günlük sohbet", en: "Daily conversation", ku: "Axaftina rojane" },
  rpPhilosophy: { tr: "Felsefe", en: "Philosophy", ku: "Felsefe" },
  rpIdeology: { tr: "İdeoloji", en: "Ideology", ku: "Îdeolojî" },
  rpHistory: { tr: "Tarih", en: "History", ku: "Dîrok" },
  rpPsychology: { tr: "Psikoloji", en: "Psychology", ku: "Psîkolojî" },
  rpPower: { tr: "Güç ve otorite", en: "Power & authority", ku: "Hêz û desthilat" },
  rpMotivation: {
    tr: "Başarı ve motivasyon",
    en: "Success & motivation",
    ku: "Serkeftin û motîvasyon",
  },
  rpEngineering: {
    tr: "Mühendislik ve kod",
    en: "Engineering & coding",
    ku: "Endazyarî û kodkirin",
  },
  rpNapoleon: { tr: "Napolyon", en: "Napoleon", ku: "Napoleon" },
} as const satisfies Record<string, Loc>;

export type MessageKey = keyof typeof messages;

export function t(lang: UiLanguage, key: MessageKey): string {
  const row = messages[key];
  return row[lang] || row.en;
}

export function tFill(lang: UiLanguage, key: MessageKey, vars: Record<string, string | number>): string {
  let out = t(lang, key);
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{${k}}`, String(v));
  }
  return out;
}
