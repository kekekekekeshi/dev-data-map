/** 身份模拟器：切换角色 → 跳转默认落点 + 重置默认筛选 + 应用可见范围 */
import { Select, Tooltip } from "antd";
import { useNavigate } from "react-router-dom";
import { PERSONAS } from "../mock/catalog";
import { useAppStore } from "../store/app";
import type { PersonaKey } from "../types";

export function PersonaSwitch({ dark }: { dark?: boolean }) {
  const personaKey = useAppStore((s) => s.personaKey);
  const setPersona = useAppStore((s) => s.setPersona);
  const navigate = useNavigate();
  const persona = PERSONAS.find((p) => p.key === personaKey)!;

  return (
    <Tooltip title={`${persona.personName} · ${persona.description}`}>
      <Select
        size="small"
        className={dark ? "persona-select-dark" : undefined}
        style={{ width: 200 }}
        value={personaKey}
        options={PERSONAS.map((p) => ({ label: `${p.label}（${p.personName.split(" · ")[0]}）`, value: p.key }))}
        onChange={(key: PersonaKey) => {
          setPersona(key);
          const target = PERSONAS.find((p) => p.key === key)!;
          navigate(target.home);
        }}
      />
    </Tooltip>
  );
}
