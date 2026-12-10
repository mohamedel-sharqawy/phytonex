"""Create demo accounts (safe to run more than once).  python seed_demo.py
All accounts use the password: demo12345"""
from app import auth, database

PASSWORD = "demo12345"
USERS = [
    ("م. سارة المنصوري", "sara@phytonex.demo", ["engineer"], "الدقهلية", "مهندسة زراعية — أمراض الحبوب والذرة", "الذرة والقمح"),
    ("م. كريم الشاذلي", "karim@phytonex.demo", ["engineer"], "البحيرة", "مهندس استشاري — وقاية البطاطس", "البطاطس"),
    ("الحاج محمود عبد السلام", "mahmoud@phytonex.demo", ["farmer"], "الدقهلية", "مزارع — الذرة والقمح", "الذرة • القمح"),
    ("أحمد سليمان", "ahmed@phytonex.demo", ["farmer"], "البحيرة", "مزارع — البطاطس", "البطاطس"),
    ("د. طارق زيدان", "tarek@phytonex.demo", ["researcher"], "مركز البحوث الزراعية", "باحث رئيسي", "الرؤية الحاسوبية"),
    ("ندى الهواري", "nada@phytonex.demo", ["farmer", "engineer"], "كفر الشيخ", "مزارعة ومهندسة زراعية", "الأرز"),
]

if __name__ == "__main__":
    database.init_db()
    for name, email, roles, region, title, specialty in USERS:
        if database.get_user_by_email(email):
            continue
        database.create_user(name=name, email=email, password_hash=auth.hash_password(PASSWORD),
                             roles=roles, region=region, title=title, specialty=specialty)
        print("created", email, roles)
