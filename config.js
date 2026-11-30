// 월말 실사 앱 설정
// API_URL: 구글 앱스 스크립트를 배포하면 나오는 웹앱 주소(…/exec). 비워 두면 "시험 모드"(이 기기에만 저장, 비밀번호 매장 0000·본사 1234).
window.APP_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbzlxXhActt5FZ5btUbrCZ60IRVF4bKgzOYI0AsaBvTgKXtDSz6x5QDL-j_qBKo8izKaUw/exec',
  APP_NAME: '이정그룹 월말 실사',
  STORES: [
    { id: 'samsung', name: '해봉정육 삼성점' }, { id: 'yeouido', name: '해봉정육 여의도점' }, { id: 'mugyo', name: '해봉정육 무교점' },
    { id: 'sicheong', name: '해봉 시청점' }, { id: 'mokdong', name: '해봉 목동점' }, { id: 'centerone', name: '뚝심한우 센터원점' },
    { id: 'seolleung', name: '뚝심한우 선릉역점' }, { id: 'mapo', name: '해봉 숙성육관 마포점' }, { id: 'wootap', name: '우탭 강남점' },
    { id: 'daesong', name: '대송참숯 여의도점' }, { id: 'gwanghwamun', name: '대송참숯 광화문점' }, { id: 'ungarden', name: '유엔가든 역삼점' },
    { id: 'noransang', name: '노란상소갈비 강남직영점' }
  ]
};
