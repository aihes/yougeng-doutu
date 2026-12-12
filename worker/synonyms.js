// 48 high-frequency Chinese chat scenario & emotion synonym groups with English reaction mappings.
// Designed to bridge colloquial Chinese phrases -> actual ChineseBQB/Emoticon titles & global meme keywords.

export const SYNONYM_GROUPS = [
  {
    id: 'huabing',
    triggers: ['画饼', '大饼', '饼', '老板画饼', '空头支票', '画大饼', 'boss promises', 'boss'],
    zh: ['老板', '画饼', '假笑', '打工', '翻白眼', '不信', '真香', '呵呵', '王境泽', '商业头盔'],
    en: ['boss', 'lie', 'skeptical', 'fake smile', 'clown'],
  },
  {
    id: 'dagong',
    triggers: ['打工', '打工人', '上班', '搬砖', '社畜', '工位', '职场', '工资', '发工资', '穷'],
    zh: ['打工', '上班', '搬砖', '老板', '咸鱼', '累', '不想', '程序员', 'V2 日常'],
    en: ['work', 'office', 'tired', 'monday', 'broke'],
  },
  {
    id: 'jiaban',
    triggers: ['加班', '通宵', '改需求', '需求', '开会', '周一', '早八', '不想干活', '不想上班', '干活', 'monday mood', 'monday'],
    zh: ['加班', '上班', '打工', '不想', '累', '困', '咸鱼', '躺', '程序员', '哭'],
    en: ['monday', 'overtime', 'tired', 'work', 'exhausted'],
  },
  {
    id: 'moyu',
    triggers: ['摸鱼', '划水', '偷懒', '带薪', '拉屎', '发呆', '水群'],
    zh: ['摸鱼', '咸鱼', '滑稽', '暗中观察', '躺', '呆萌', '打工'],
    en: ['slacking', 'lazy', 'bored', 'procrastinating'],
  },
  {
    id: 'xiaban',
    triggers: ['下班', '放假', '周末', '周五', '溜了', '润了', '跑路', '撤了', '告辞'],
    zh: ['下班', '溜', '开心', '拜拜', '再见', '跑', '自由', '冲'],
    en: ['leaving', 'weekend', 'happy', 'freedom', 'bye'],
  },
  {
    id: 'fafeng',
    triggers: ['发疯', '疯了', '精神状态', '创飞', '崩溃', '抓狂', '破大防', '要疯', 'this is fine', 'brain fried'],
    zh: ['疯', '沙雕', '慌', '哭', '生气', '炸', '救命', '暴走', '滑稽'],
    en: ['this is fine', 'brain', 'crazy', 'panik', 'chaos'],
  },
  {
    id: 'bailan',
    triggers: ['摆烂', '躺平', '咸鱼', '不想努力', '放弃', '算了', '毁灭吧', '随缘'],
    zh: ['咸鱼', '躺', '不想', '披被子', '睡', '累', '放弃', '佛系'],
    en: ['give up', 'fine', 'lazy', 'lying down', 'whatever'],
  },
  {
    id: 'shekong',
    triggers: ['社恐', '尴尬', '社死', '脚趾抠地', '躲起来', '不敢说话', '腼腆'],
    zh: ['慌', '害羞', '躲', '假笑', '尴尬', '披被子', '乖宝宝', '缩'],
    en: ['awkward', 'shy', 'embarrassed', 'hiding', 'nervous'],
  },
  {
    id: 'yiduluanhui',
    triggers: ['已读乱回', '胡说八道', '敷衍', '随便回', '胡言乱语', '瞎说', '装傻'],
    zh: ['滑稽', '假笑', '干嘛', '沙雕', '聊不来', '装傻', '敷衍'],
    en: ['nonsense', 'troll', 'sarcastic', 'whatever'],
  },
  {
    id: 'shoudao',
    triggers: ['收到', '好的', '好滴', '好嘞', '没问题', '了解', '明白', '安排', '遵命', '得令', 'ok', 'roger'],
    zh: ['收到', '好的', '明白', '了解', 'ok', '没问题', '安排', '行', '乖宝宝', '点赞'],
    en: ['thumbs up', 'yes', 'approved', 'deal', 'got it'],
  },
  {
    id: 'xiexie',
    triggers: ['谢谢', '感谢', '多谢', '辛苦了', '大佬', '牛逼', '厉害', '瑞思拜', '膜拜', '三连'],
    zh: ['谢谢', '感谢', '大佬', '棒', '赞', '三连', '抱拳', '鼓掌', '比心'],
    en: ['thank you', 'applause', 'respect', 'thumbs up', 'amazing'],
  },
  {
    id: 'wuyu',
    triggers: ['无语', '无语住了', '沉默', '栓q', '服了', '汗颜', '一言难尽', '呵呵', '就这', 'no comment'],
    zh: ['无语', '白眼', '翻白眼', '假笑', '聊不来', '嫌弃', '呵', '滑稽', '干嘛', '一时语塞'],
    en: ['speechless', 'no comment', 'bruh', 'awkward', 'facepalm'],
  },
  {
    id: 'xianqi',
    triggers: ['嫌弃', '白眼', '翻白眼', '滚', '走开', '离我远点', '别挨我', '恶心'],
    zh: ['嫌弃', '白眼', '翻白眼', '滚', '不要', '走开', '聊不来', '鄙视'],
    en: ['disgusted', 'eyeroll', 'nope', 'ew', 'go away'],
  },
  {
    id: 'lipu',
    triggers: ['离谱', '逆天', '抽象', '奇葩', '什么鬼', '这合理吗', '大受震撼', '迷惑'],
    zh: ['懵', '问号', '什么', '震撼', '滑稽', '沙雕', '可你也不能', '干嘛'],
    en: ['wtf', 'confused', 'shocked', 'surprised', 'excuse me'],
  },
  {
    id: 'zhenjing',
    triggers: ['震惊', '惊讶', '卧槽', '天哪', '吓死', '惊呆', '不会吧', '真的假的', '离大谱'],
    zh: ['震惊', '惊', '吓', '慌', '什么', '懵', '突然', '不会吧'],
    en: ['shocked', 'surprised', 'pikachu', 'omg', 'panik'],
  },
  {
    id: 'wenhao',
    triggers: ['问号', '懵', '懵逼', '疑惑', '啥意思', '看不懂', '什么情况', '黑人问号', '困惑', '迷茫'],
    zh: ['问号', '懵', '什么', '怎么', '思考', '干嘛', '呆萌', '不懂'],
    en: ['confused', 'question', 'thinking', 'what', 'math'],
  },
  {
    id: 'pofang',
    triggers: ['破防', '扎心', '心碎', '绷不住', '玉玉', 'emo', '难受', '心痛', '芭比q'],
    zh: ['哭', '委屈', '泪', '难过', '伤心', '心碎', '嘤嘤', '惨'],
    en: ['sad', 'crying', 'pain', 'heartbroken', 'harold'],
  },
  {
    id: 'weiqu',
    triggers: ['委屈', '难过', '伤心', '悲伤', '嘤嘤', '宝宝委屈', '可怜', '求安慰'],
    zh: ['委屈', '哭', '嘤嘤', '泪', '难过', '可怜', '乖宝宝', '抱抱'],
    en: ['sad', 'crying', 'puppy eyes', 'please'],
  },
  {
    id: 'ku',
    triggers: ['哭', '大哭', '流泪', '泪目', '呜呜', '泪崩', '哭死'],
    zh: ['哭', '泪', '委屈', '嘤嘤', '呜', '伤心'],
    en: ['crying', 'tears', 'sad', 'sobbing'],
  },
  {
    id: 'kaixin',
    triggers: ['开心', '快乐', '高兴', '耶', '爽', '美滋滋', '好耶', '庆祝', '成功'],
    zh: ['开心', '高兴', '笑', '哈哈', '耶', '棒', '快乐', '欢呼'],
    en: ['happy', 'celebrate', 'success', 'excited', 'joy'],
  },
  {
    id: 'haha',
    triggers: ['哈哈', '笑死', '搞笑', '爆笑', '乐', '蚌埠住了', '哈哈哈', '绝了', '太好笑了'],
    zh: ['哈哈', '笑', '滑稽', '沙雕', '假笑', '乐', '开心', '王境泽'],
    en: ['laugh', 'funny', 'lol', 'haha', 'wheeze'],
  },
  {
    id: 'chigua',
    triggers: ['吃瓜', '看戏', '围观', '八卦', '瓜', '前排', '暗中观察', '偷看'],
    zh: ['吃瓜', '瓜', '暗中观察', '围观', '偷看', '看戏', '滑稽'],
    en: ['popcorn', 'drama', 'watching', 'peeking', 'gossip'],
  },
  {
    id: 'cuigeng',
    triggers: ['催更', '快点', '搞快点', '急了', '等不及', '催', '好了没', '速来'],
    zh: ['快', '急', '催', '等', '敲', '干嘛', '什么时间了', '冲'],
    en: ['waiting', 'hurry', 'impatient', 'skeleton waiting'],
  },
  {
    id: 'kun',
    triggers: ['困', '好困', '想睡', '睡觉', '熬夜', '晚安', '早安', '起床', '赖床'],
    zh: ['困', '睡', '披被子', '晚安', '躺', '早安', '醒', '被子'],
    en: ['sleepy', 'tired', 'bed', 'goodnight', 'sleeping'],
  },
  {
    id: 'lei',
    triggers: ['累', '好累', '疲惫', '心累', '榨干', '虚脱', '歇会儿', '瘫'],
    zh: ['累', '困', '躺', '咸鱼', '不想', '睡', '哭', '晕'],
    en: ['tired', 'exhausted', 'burnout', 'done', 'sleepy'],
  },
  {
    id: 'e',
    triggers: ['饿', '好饿', '馋', '想吃', '夜宵', '外卖'],
    zh: ['饿', '吃', '白白在吃啥', '好吃', '饭', '肉', '奶茶'],
    en: ['hungry', 'food', 'eating', 'starving'],
  },
  {
    id: 'ganfan',
    triggers: ['干饭', '吃饭', '恰饭', '开饭', '美食', '好吃', '奶茶', '火锅', '烧烤', '喝茶'],
    zh: ['吃', '干饭', '饭', '白白在吃啥', '饿', '好吃', '真香', '喝'],
    en: ['eating', 'food', 'dinner', 'hungry', 'delicious'],
  },
  {
    id: 'cat',
    triggers: ['猫', '猫咪', '猫猫', '喵', '小猫', '橘猫', '喵星人', '哈基米'],
    zh: ['猫', '喵', '猫女孩', '猫狗整合', '嗷大喵'],
    en: ['cat', 'kitten', 'meow', 'polite cat'],
  },
  {
    id: 'dog',
    triggers: ['狗', '狗狗', '狗头', '修勾', '旺财', '柴犬', 'doge', '二哈', '小狗'],
    zh: ['狗', 'Doge', '猫狗整合', '汪', '柴犬'],
    en: ['dog', 'doge', 'cheems', 'shiba'],
  },
  {
    id: 'panda',
    triggers: ['熊猫', '熊猫头', '熊猫人', '金馆长', '蘑菇头'],
    zh: ['熊猫', '熊猫人', '金馆长', '蘑菇头', '滑稽'],
    en: ['panda', 'reaction', 'troll'],
  },
  {
    id: 'pig',
    triggers: ['猪', '小猪', '猪猪', '佩奇', '猪头'],
    zh: ['猪', '小猪佩奇', '胖'],
    en: ['pig', 'fat', 'chubby'],
  },
  {
    id: 'hamster',
    triggers: ['仓鼠', '鼠鼠', '兔子', '兔兔', '企鹅', '鸭子', '小鸡'],
    zh: ['仓鼠', 'Bison 仓鼠', '兔子', '冷兔', '企鹅', '鸭', '小幺鸡'],
    en: ['hamster', 'rabbit', 'penguin', 'duck'],
  },
  {
    id: 'jiayou',
    triggers: ['加油', '冲鸭', '奥利给', '你可以的', '打气', '鼓励', '必胜', '干杯'],
    zh: ['加油', '冲', '棒', '赞', '开心', '三连', '巴啦啦能量'],
    en: ['you got this', 'cheer', 'motivation', 'fighting', 'success'],
  },
  {
    id: 'motou',
    triggers: ['摸头', '摸摸头', '乖', '揉揉', '顺毛', '乖巧'],
    zh: ['摸', '乖', '乖宝宝', '可爱', '抱抱', '头'],
    en: ['pat', 'headpat', 'cute', 'comfort'],
  },
  {
    id: 'baobao',
    triggers: ['抱抱', '贴贴', '拥抱', '求抱抱', '蹭蹭', '亲亲', '么么哒'],
    zh: ['抱', '亲', '么么哒', '爱', '可爱', '乖宝宝', '比心'],
    en: ['hug', 'cuddle', 'love', 'cute', 'kiss'],
  },
  {
    id: 'lianai',
    triggers: ['恋爱', '喜欢', '爱你', '心动', '比心', '表白', '甜甜', '秀恩爱', '单身狗'],
    zh: ['爱', '喜欢', '比心', '亲', '么么哒', '害羞', '心动', '狗'],
    en: ['love', 'heart', 'crush', 'blush', 'cute'],
  },
  {
    id: 'cpu',
    triggers: ['cpu', 'cpu烧了', '烧了', '大脑过载', '死机', '宕机', '卡壳', '卡住了', '脑子转不动', '冒烟', 'overload'],
    zh: ['烧', '脑', '卡', '晕', '懵', '思考', '问号', '程序员', '慌', '炸'],
    en: ['brain', 'confused', 'loading', 'math', 'overload', 'error'],
  },
  {
    id: 'buxing',
    triggers: ['不行', '不要', '拒绝', '不可以', '达咩', 'no', '别', '停', '算了吧', '不可能'],
    zh: ['不要', '不', '拒绝', '不行', '停', '滚', '可你也不能', '达咩'],
    en: ['no', 'nope', 'stop', 'refuse', 'drake'],
  },
  {
    id: 'shengqi',
    triggers: ['生气', '气死', '怒', '愤怒', '火大', '打人', '揍你', '刀了', '忍不了', '暴躁'],
    zh: ['生气', '气', '打', '刀', '怒', '菜刀', '滚', '锤'],
    en: ['angry', 'mad', 'rage', 'fury', 'fight'],
  },
  {
    id: 'daoqian',
    triggers: ['对不起', '抱歉', '错了', '认错', '原谅', '跪了', '滑跪', '求放过'],
    zh: ['对不起', '错', '跪', '求', '委屈', '乖宝宝', '道歉'],
    en: ['sorry', 'apologize', 'forgive', 'guilty'],
  },
  {
    id: 'baituo',
    triggers: ['拜托', '求求', '求你', '帮帮忙', '大佬救命', '救命', 'sos'],
    zh: ['求', '拜托', '救命', '委屈', '嘤嘤', '乖宝宝', '慌'],
    en: ['please', 'help', 'begging', 'save me'],
  },
  {
    id: 'huaji',
    triggers: ['滑稽', '狗头保命', '阴阳', '懂的都懂', '懂得都懂', '妙啊', '坏笑', '偷笑'],
    zh: ['滑稽', '披被子的滑稽', '坏笑', '假笑', 'Doge', '猥琐萌', '笑'],
    en: ['smug', 'troll', 'sarcastic', 'wink', 'evil'],
  },
  {
    id: 'zhenxiang',
    triggers: ['真香', '打脸', '反转', '大型打脸', '口嫌体正直'],
    zh: ['王境泽', '真香', '打脸', '吃', '滑稽'],
    en: ['plot twist', 'clown', 'guilty', 'actually'],
  },
  {
    id: 'programmer',
    triggers: ['程序员', '写代码', '代码', 'bug', '报错', '上线', '发版', '删库', '测试', '提测', 'python', 'linux', 'ship it', 'cat typing'],
    zh: ['程序员', 'GNU Linux', 'Python 中文', 'V2 日常', '加班', '烧', '慌', '哭'],
    en: ['coding', 'ship it', 'cat typing', 'programmer', 'computer'],
  },
  {
    id: 'money',
    triggers: ['钱', '发财', '暴富', '没钱', '吃土', '花钱', '买买买', '富婆', '打钱', 'take my money'],
    zh: ['钱', '穷', '富', '发财', '哭', '打工'],
    en: ['take my money', 'money', 'stonks', 'rich', 'shut up and take my money'],
  },
  {
    id: 'thinking',
    triggers: ['思考', '沉思', '让我想想', '研究', '分析', '怀疑', '不对劲', '有内鬼'],
    zh: ['思考', '想', '暗中观察', '问号', '侦探', '怀疑'],
    en: ['thinking', 'suspicious', 'fry', 'rollsafe', 'conspiracy'],
  },
  {
    id: 'respect',
    triggers: ['厉害', '太强了', '牛', '666', '绝绝子', 'yyds', '赞', '点赞', '优秀', '专业'],
    zh: ['赞', '棒', '强', '大佬', '三连', '鼓掌', '优秀'],
    en: ['thumbs up', 'applause', 'chad', 'nice', 'stonks'],
  },
  {
    id: 'anime',
    triggers: ['二次元', '胡桃', '2233', '小埋', '纱雾', '龙女仆', '萌', '可爱', '老婆', '贴贴'],
    zh: ['七濑胡桃', '2233 娘', '干物妹小埋', '和泉纱雾', '小林家的龙女仆', '兽耳酱', '可爱', '萌'],
    en: ['anime', 'cute', 'kawaii', 'blush'],
  },
];

// Chinese -> Memegen template semantic hints so Chinese queries match relevant Memegen templates directly
export const MEMEGEN_ZH_HINTS = {
  fine: ['没事', '崩溃', '发疯', '摆烂', '加班', '烧', '火', '淡定', '问题不大'],
  doge: ['狗', '狗头', '柴犬', '滑稽', '厉害', '无语'],
  fry: ['怀疑', '思考', '不对劲', '不信', '画饼', '眯眼'],
  drake: ['不要', '不行', '拒绝', '对比', '选择', '真香', '好的'],
  buzz: ['到处', '全是', '震惊', '太多', '无语', 'bug'],
  success: ['成功', '开心', '加油', '好耶', '爽', '下班'],
  harold: ['假笑', '痛苦', '破防', '尴尬', '打工', '社畜', '老板', '无语'],
  'distracted-bf': ['看', '花心', '移情别恋', '真香', '对比', '摸鱼'],
  stonks: ['钱', '发财', '暴富', '涨', '牛', '厉害', '赢'],
  'woman-yelling-at-cat': ['猫', '吵架', '生气', '无语', '委屈', '指责'],
  rollsafe: ['聪明', '思考', '脑', '机智', '滑稽', '摸鱼'],
  pigeon: ['问号', '懵', '离谱', '这是', '迷惑', '看不懂'],
  disastergirl: ['坏笑', '火', '烧', '发疯', '毁灭', '看戏'],
  'two-buttons': ['选择', '纠结', '慌', '流汗', '难', '怎么办'],
  brain: ['脑', 'cpu', '烧', '聪明', '进化', '思考', '离谱'],
  'change-my-mind': ['辩论', '杠', '说服', '淡定', '喝茶'],
  gru: ['计划', '老板', '画饼', '反转', '懵', '离谱'],
  'panik-kalm-panik': ['慌', '淡定', '震惊', '发疯', '加班', 'bug'],
  spiderman: ['指', '甩锅', '一样', '彼此', '滑稽'],
  'awkward-awesome': ['尴尬', '社恐', '反转'],
  awkward: ['尴尬', '社恐', '社死', '无语'],
  blb: ['倒霉', '惨', '破防', '哭'],
  cmm: ['辩论', '淡定', '喝茶'],
  ds: ['选择', '纠结', '流汗', '慌'],
  gb: ['脑', 'cpu', '烧', '聪明'],
  iw: ['疯狂', '发疯', '怒', '狼'],
  kermit: ['喝茶', '吃瓜', '看戏', '淡定', '无语'],
  ll: ['笑', '哈哈', '开心'],
  mb: ['猫', '生气', '嫌弃', '不开心'],
  mordor: ['不可能', '难', '不行', '不要'],
  mw: ['保证', '画饼', '老板', '真香'],
  nice: ['赞', '棒', '厉害', '不错', '收到'],
  noidea: ['不懂', '懵', '问号', '狗', '程序员', 'cpu'],
  oag: ['爱', '恋爱', '盯', '吓'],
  office: ['上班', '打工', '老板', '无语', '职场'],
  oprah: ['人人有份', '发钱', '开心', '老板'],
  philosoraptor: ['思考', '沉思', '问号', '哲学'],
  ptj: ['吵架', '生气', '怒', '甩椅'],
  red: ['生气', '嫌弃', '无语', '骂'],
  regret: ['后悔', '错了', '破防', '哭'],
  remembers: ['记得', '回忆', '懂的都懂'],
  sadfrog: ['哭', '难过', '委屈', '破防', '青蛙', 'emo'],
  sarcasticbear: ['阴阳', '呵呵', '假笑', '无语', '敷衍'],
  sb: ['嫌弃', '坏', '渣', '离谱'],
  scc: ['震惊', '顿悟', '懵', '脑'],
  sf: ['尴尬', '社恐', '无语', '海豹'],
  sk: ['怀疑', '不信', '画饼', '嫌弃', '无语'],
  sohappy: ['开心', '高兴', '幸福'],
  sohot: ['火', '热', '流行', '爆'],
  spongebob: ['嘲讽', '阴阳', '海绵宝宝', '滑稽'],
  stop: ['停', '不要', '不行', '拒绝'],
  'stop-it': ['停', '不要', '救命', '无语'],
  ugandanknuck: ['懵', '问号', '找路'],
  'whatyear': ['什么时间', '懵', '震惊', '熬夜'],
  wonka: ['阴阳', '呵呵', '画饼', '假笑', '无语'],
  worst: ['惨', '破防', '倒霉', '哭'],
  xy: ['到处', '全是', '催', '冲'],
  yallgot: ['求', '拜托', '想要', '馋', '催更'],
  yodawg: ['套娃', '滑稽', '笑'],
  yuno: ['生气', '催', '为什么', '干嘛', '崩溃'],
};

/**
 * Expand a query using built-in 48 synonym groups.
 * Returns { zh: string[], en: string[], matchedGroups: number }
 */
export function expandWithSynonyms(rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return { zh: [], en: [], matchedGroups: 0 };

  const zhSet = new Set();
  const enSet = new Set();
  let matchedGroups = 0;

  for (const group of SYNONYM_GROUPS) {
    const hit = group.triggers.some((t) => {
      const lt = t.toLowerCase();
      return q.includes(lt) || (q.length >= 2 && lt.length >= 2 && lt.includes(q));
    });
    if (hit) {
      matchedGroups++;
      for (const term of group.zh) zhSet.add(term);
      for (const term of group.en) enSet.add(term);
    }
  }

  // Also extract any ASCII English words directly present in the query
  const asciiWords = q.match(/[a-z]{2,}/g) || [];
  for (const w of asciiWords) enSet.add(w);

  return {
    zh: [...zhSet],
    en: [...enSet],
    matchedGroups,
  };
}
