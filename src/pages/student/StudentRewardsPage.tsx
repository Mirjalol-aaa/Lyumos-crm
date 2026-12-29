import React, { useEffect, useMemo, useState } from 'react';
import { INITIAL_REWARDS } from '../../data/rewardsData';
import { RewardItem } from '../../types/admin';
import { useCRM } from '../../context/CRMContext';
import { useLMS } from '../../context/LMSContext';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import {
  Sparkles,
  Coins,
  Award,
  CheckCircle2,
  FileText,
  GraduationCap,
  Zap,
  AlertCircle,
  Info,
} from 'lucide-react';

export const StudentRewardsPage: React.FC = () => {
  const { students, attendanceRecords } = useCRM();
  const { activeStudentId, submissions } = useLMS();

  const currentStudent = students.find((s) => s.id === activeStudentId) || null;
  const claimStorageKey = `lumos_reward_claims_${currentStudent?.id || 'unlinked'}`;

  const [claimedItems, setClaimedItems] = useState<Array<{ id: string; title: string; cost: number }>>([]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(claimStorageKey);
      setClaimedItems(raw ? JSON.parse(raw) : []);
    } catch {
      setClaimedItems([]);
    }
  }, [claimStorageKey]);

  // Compute XP and earned coins directly from verified graded homework & attendance
  const progressStats = useMemo(() => {
    if (!currentStudent) {
      return { totalXp: 0, earnedCoins: 0, spentCoins: 0, availableCoins: 0, level: 1, nextLevelXp: 200, levelProgress: 0 };
    }

    const myGradedSubs = submissions.filter(
      (s) => s.studentId === currentStudent.id && s.status === 'graded'
    );
    const homeworkXp = myGradedSubs.reduce((sum, s) => sum + (s.score || 0), 0);
    const attendanceCount = attendanceRecords.filter(
      (r) => r.studentId === currentStudent.id && (r.status === 'Present' || r.status === 'Late')
    ).length;

    const totalXp = homeworkXp + attendanceCount * 15;
    const earnedCoins = Math.floor(totalXp / 5);
    const spentCoins = claimedItems.reduce((sum, c) => sum + c.cost, 0);
    const availableCoins = Math.max(0, earnedCoins - spentCoins);

    const level = Math.floor(totalXp / 200) + 1;
    const xpInLevel = totalXp % 200;
    const levelProgress = Math.round((xpInLevel / 200) * 100);

    return {
      totalXp,
      earnedCoins,
      spentCoins,
      availableCoins,
      level,
      nextLevelXp: 200 - xpInLevel,
      levelProgress,
    };
  }, [currentStudent, submissions, attendanceRecords, claimedItems]);

  const handleRedeem = (reward: RewardItem) => {
    if (progressStats.availableCoins < reward.costCoins) {
      setFeedback({
        type: 'error',
        text: `Tangalaringiz yetarli emas (kerak: ${reward.costCoins}, mavjud: ${progressStats.availableCoins}). Vazifa va davomat orqali ko‘proq tanga to‘plang.`,
      });
      return;
    }

    const updated = [...claimedItems, { id: reward.id, title: reward.title, cost: reward.costCoins }];
    setClaimedItems(updated);
    localStorage.setItem(claimStorageKey, JSON.stringify(updated));
    setFeedback({
      type: 'success',
      text: `"${reward.title}" so‘rovi mahalliy ro‘yxatga saqlandi. Sovg‘ani olish uchun markaz administratoriga murojaat qiling.`,
    });
  };

  if (!currentStudent) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10">
        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-8 text-center space-y-3">
          <AlertCircle className="w-9 h-9 text-[#C89B3C] mx-auto" />
          <h2 className="text-lg font-bold text-[#1F2937]">O‘quvchi profili biriktirilmagan</h2>
          <p className="text-sm text-[#667085] max-w-md mx-auto">
            Tangalar va sovg‘alarni ko‘rish uchun hisobingizga o‘quvchi profili (`student_id`) bog‘langan bo‘lishi kerak.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg border border-[#C89B3C]/30 bg-[#F7F0E2] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#8A641C]">
              Gamification (Beta)
            </span>
            <span className="text-xs text-[#667085]">
              Baholangan vazifalar va davomat asosida hisoblangan ballar
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1F2937]">
            Lumos Coins Sovg‘alar Do‘koni
          </h1>
        </div>

        {/* Coins Balance Widget */}
        <div className="flex items-center gap-3 rounded-2xl border border-[#E8D8B8] bg-[#F7F0E2] px-4 py-2.5 shadow-xs">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C89B3C] font-bold text-white shadow-xs">
            <Coins className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A641C]">
              Mavjud Tangalaringiz
            </span>
            <p className="text-xl font-bold text-[#6F1028]">
              {progressStats.availableCoins} Coins
            </p>
          </div>
        </div>
      </div>

      {/* Honest Beta Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[#E8D8B8] bg-[#F7F0E2]/70 px-4 py-3 text-xs text-[#6F1028]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#C89B3C]" />
        <span>
          Tangalar real davomat va baholangan uyga vazifalaringizdan avtomatik hisoblanadi. Sovg‘a buyurtmalari hozircha brauzerda saqlanadi va markaz administratori bilan bevosita tasdiqlanadi.
        </span>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'border-[#16A36A]/30 bg-[#E8F7F0] text-[#16A36A]'
              : 'border-[#C0392B]/25 bg-[#FDECEC] text-[#C0392B]'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Level Progression */}
      <div className="rounded-2xl border border-[#E7E1D8] bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-[#6F1028] font-bold text-[#C89B3C] shadow-xs">
              <Zap className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <Badge variant="gold" size="sm">
                  Level {progressStats.level}
                </Badge>
                <span className="text-xs font-medium text-[#667085]">
                  {currentStudent?.fullName || 'O‘quvchi'}
                </span>
              </div>
              <h3 className="mt-1 text-base font-bold text-[#1F2937]">
                Keyingi darajagacha {progressStats.nextLevelXp} XP qoldi
              </h3>
            </div>
          </div>

          <div className="w-full space-y-1.5 sm:w-64">
            <div className="flex justify-between text-xs font-semibold text-[#667085]">
              <span>Jami XP:</span>
              <span className="font-mono text-[#6F1028]">{progressStats.totalXp} XP</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3EEE7]">
              <div
                className="h-full rounded-full bg-[#C89B3C] transition-all"
                style={{ width: `${progressStats.levelProgress}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Rewards Catalog Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
        {INITIAL_REWARDS.map((reward) => {
          const canAfford = progressStats.availableCoins >= reward.costCoins;

          return (
            <div
              key={reward.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E7E1D8] bg-white p-5 shadow-xs transition-colors hover:border-[#C89B3C]/50"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-[#F3EEE7] px-2.5 py-1 text-[10px] font-bold text-[#667085]">
                    {reward.category}
                  </span>
                  <Badge variant="gold" hasDot>
                    {reward.costCoins} Coins
                  </Badge>
                </div>

                <div className="mt-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#F7E9ED] text-[#6F1028]">
                  {reward.icon === 'FileText' && <FileText className="h-6 w-6" />}
                  {reward.icon === 'GraduationCap' && <GraduationCap className="h-6 w-6" />}
                  {reward.icon === 'Sparkles' && <Sparkles className="h-6 w-6" />}
                  {reward.icon === 'Award' && <Award className="h-6 w-6" />}
                </div>

                <h3 className="mt-4 text-sm font-bold text-[#1F2937]">{reward.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#667085]">
                  {reward.description}
                </p>
              </div>

              <div className="mt-5 border-t border-[#E7E1D8] pt-4">
                <Button
                  size="sm"
                  variant={canAfford ? 'gold' : 'secondary'}
                  className="w-full"
                  disabled={!canAfford}
                  onClick={() => handleRedeem(reward)}
                >
                  {canAfford ? `${reward.costCoins} Coins bilan so‘rash` : `Yetarli emas (${reward.costCoins})`}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
