"""High-specificity flags for observed technical mistranslations into Vietnamese.
A flag requires a source term AND an incompatible target rendering. It is not a
general translation score; normal source sentences may legitimately contain both
terms, so source exceptions are explicit. Never rewrite without a source review.
"""
import re
_RULES=[
 (r'\b(?:dämpfer|stoßdämpfer|schwingungsdämpfer)\w*\b',r'\b(?:máy hút bụi|máy hút|thợ lặn)\b',r'\b(?:staubsauger|sauggerät|sauger|taucher|tauchen)\w*\b','damper'),
 (r'\b(?:masseschwinger|einmassenschwinger|mehrmassenschwinger)\b',r'\b(?:con dao|thùng khối lượng|bộ sưu tập đa khối)\b',r'\b(?:messer|behälter|sammlung)\w*\b','mass oscillator'),
 (r'\bpendel\w*\b',r'\bcon đường\b',r'\b(?:weg|straße|pfad)\w*\b','pendulum'),
 (r'\bk\s*[-–]?\s*nearest\s+neighbou?rs?\b',r'\bgần gũi nhất\b',r'\b(?:nahestehend|freund|vertraut)\w*\b','k-nearest neighbors'),
 (r'\bregression\w*\b',r'\b(?:lần trở lại|các lần trở lại)\b',r'\b(?:zurückkehr|rückkehr|wiederkehr)\w*\b','regression'),
 (r'\bbetriebsrat\w*\b|\bgesamtbetriebsrat\w*\b',r'\bhội đồng công trình\b',r'\b(?:bauwerk|bauvorhaben)\w*\b','works council'),
 (r'\bradträger\w*\b',r'\btàu sân bay\b',r'\bflugzeugträger\w*\b','wheel carrier'),
 (r'\brollprüfstand\w*\b',r'\b(?:băng ghế thử nghiệm cuộn|băng thử nghiệm cuộn)\b',r'\bpapierrolle\w*\b','roller test rig'),
 (r'\bnext generation (?:crane|train)\b',r'\b(?:cần trục thế hệ tiếp theo|cần cẩu thế hệ tiếp theo)\b',r'\b(?:baukran|kransteuerung)\w*\b','DLR Next Generation Train'),
 (r'(?=.*\bfahrwerk\w*\b)(?=.*\b(?:radsätze|radsatz|hochgeschwindigkeitsverkehr|schiene|zug)\w*\b)',r'\bthiết bị hạ cánh\b',r'\b(?:flugzeug|landung)\w*\b','rail running gear'),
 (r'\b(?:testdruck|druckzeit|druck abzubrechen|druck zu starten|druck startet)\w*\b',r'\b(?:áp lực|áp suất)\b',r'\b(?:druckkraft|drucksensor|taste)\w*\b','3D printing'),

 (r'\bрослин\w*\b',r'\bnhà máy\b',r'\b(?:завод|фабрик)\w*\b','botanical plants'),
 (r'\bефемероїд\w*\b|\bефемеройд\w*\b',r'\b(?:con phù du|những con phù du)\b',r'\bкомах\w*\b','spring ephemeral plants'),
 (r'\bпі[кc]апі\b',r'\bxe bán tải\b',r'\b(?:автомобіл|вантажівк)\w*\b','PKP publishing project'),
 (r'\barti[ck]al processing charge\b|\barticle processing charge\b',r'\bphí xử lý nghệ thuật\b',r'\b(?:мистецтв|artwork)\w*\b','article processing charge'),
 (r'\bлогістичн\w*\s+функці\w*\b',r'\b(?:hàm|chức năng) hậu cần\b',r'\b(?:постачан|транспорт)\w*\b','logistic function'),
 (r'\bheavy side\b|\bheaviside\b',r'\b(?:hàm|chức năng) bên nặng\b',r'\b(?:важк|вагов)\w*\s+сторон\w*\b','Heaviside step function'),
 (r'\b(?:idle|IDLE)\b',r'\bchế độ nhàn rỗi\b',r'\b(?:режим|простій)\w*\b','Python IDLE'),

 (r'\b(?:канонічн|кононічн|кономічн)\w*\s+форм\w*\b',r'\b(?:dạng truyện tranh|dạng cononic)\b',r'\bкомікс\w*\b','linear programming canonical form'),
 (r'\b(?:продуктовн|продуктовнор)\w*\b|\bproduct owner\b',r'\b(?:nhà sản xuất thực phẩm|người bảo vệ ủy quyền)\b',r'\b(?:харчов|їж)\w*\b','Scrum Product Owner'),
 (r'\bінкримент\w*\b|\bincrement\b',r'\b(?:buộc tội|kết tội|khoản tiền phạt|phần thưởng|truy vấn)\b',r'\b(?:звинувачен|суд|штраф|нагород|запит)\w*\b','Scrum Increment'),
 (r'\b(?:таск|саптаск)\w*\b',r'\b(?:taxi|vòi|bánh bao|bản nháp)\b',r'\b(?:таксі|кран|вареник|чернетк)\w*\b','Scrum task'),
 (r'\bdefinition of (?:done|dun)\b',r'\bđịnh nghĩa của don\b',r'\bдональд\w*\b','Scrum Definition of Done'),
 (r'\b(?:exceptions criteria|acceptance criteria)\b',r'\btiêu chí ngoại lệ\b',r'\bвинятк\w*\b','Scrum Acceptance Criteria'),
 (r'\b(?:спринт|спрінт)\w*\b',r'\b(?:chạy nước rút|cuộc chạy nước rút)\b',r'\b(?:біг|спорт)\w*\b','Scrum sprint'),
 (r'\b(?:генерування природної мови|natural language generation)\b',r'\bthế hệ ngôn ngữ tự nhiên\b',r'\bпоколін\w*\b','NLP language generation'),

 (r'\bjupyter notebook\w*\b',r'\b(?:máy tính xách tay jupyter|sổ ghi chép jupyter)\b',r'\b(?:laptop|tragbar(?:er|es) computer)\b','Jupyter Notebook'),
 (r'\bconvolution\b',r'\btích tụ\b',r'\b(?:accumulation|accumuler)\b','convolution'),
 (r'(?=.*\bespérance\b)(?=.*\b(?:monte carlo|intégrale|variance|distribution|pi theta|π|theta)\b)',r'\bhy vọng\b|\bhope\b',r'\b(?:espoir|espérer)\b','mathematical expectation'),
 (r'\blog\s+(?:de|du)\b(?=.*\b(?:intégral\w*|exponentiel\w*|mesure)\b)',r'\bnhật ký\b',r'\bjournal\b','logarithm'),
 (r'\b(?:microcanonique|macrocanonique)\b',r'\bkinh điển\b',r'\bclassique\b','microcanonical or macrocanonical'),
 (r'\bproduits? scalaires?\b',r'\bsản phẩm vô hướng\b',r'\bproduit commercial\b','scalar product'),
]
def technical_term_issue(target,source):
 for a,b,exception,concept in _RULES:
  if re.search(a,source,re.I) and re.search(b,target,re.I) and not re.search(exception,source,re.I):
   return 'technical term: '+concept
 return None
