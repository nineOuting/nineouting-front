import doneCharacter from '../../assets/characters/done.svg';
import CompleteScreen from './CompleteScreen';

export default function SignupCompletePage() {
  // 디자인 2531:179818 회원가입 완료 (넵넵 캐릭터 done)
  return (
    <CompleteScreen character={doneCharacter} title="넵! 가입이 끝났어요" message="이제 회의는 넵넵에게 맡겨 주세요." />
  );
}
