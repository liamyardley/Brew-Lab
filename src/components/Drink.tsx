import { useLiveQuery } from 'dexie-react-hooks';
import { db, saveDrinkRecipe } from '../lib/db';
import type { DrinkAssembly, DrinkIngredient, DrinkRecipe } from '../lib/types';
import { describeIngredients } from '../lib/tasting';
import { uid } from '../lib/util';
import { Icon } from './Icon';
import { Field, TextInput, useToast } from './ui';

export const emptyDrink = (): DrinkAssembly => ({ ingredients: [{ id: uid(), item: '' }] });

export const drinkFromRecipe = (r: DrinkRecipe): DrinkAssembly => ({
  name: r.name,
  notes: r.notes,
  recipeId: r.id,
  ingredients: r.ingredients.map((i) => ({ ...i, id: uid() })),
});

const sameIngredients = (a: DrinkIngredient[], b: DrinkIngredient[]) => {
  const norm = (l: DrinkIngredient[]) => JSON.stringify(l.filter((i) => i.item.trim()).map((i) => [i.item.trim(), (i.amount ?? '').trim()]));
  return norm(a) === norm(b);
};

export const sortRecipes = (list: DrinkRecipe[]) =>
  list.slice().sort((a, b) => Number(b.favourite) - Number(a.favourite) || a.name.localeCompare(b.name));

/** Ingredient rows: what, how much, remove. */
export const IngredientRows = ({ ingredients, onChange }: { ingredients: DrinkIngredient[]; onChange: (i: DrinkIngredient[]) => void }) => {
  const update = (id: string, patch: Partial<DrinkIngredient>) => onChange(ingredients.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  return (
    <div className="stack" style={{ gap: 8 }}>
      {ingredients.map((i, n) => (
        <div key={i.id} className="row" style={{ gap: 6 }}>
          <input className="input" style={{ flex: 2 }} placeholder={n === 0 ? 'e.g. Tonic water' : 'Ingredient'} value={i.item} onChange={(e) => update(i.id, { item: e.target.value })} aria-label="Ingredient" />
          <input className="input" style={{ flex: 1, minWidth: 0 }} placeholder={n === 0 ? '120 ml' : 'Amount'} value={i.amount ?? ''} onChange={(e) => update(i.id, { amount: e.target.value })} aria-label="Amount" />
          <button type="button" className="icon-btn sm" aria-label="Remove ingredient" onClick={() => onChange(ingredients.filter((x) => x.id !== i.id))}><Icon name="x" size={18} /></button>
        </div>
      ))}
      <button type="button" className="btn soft sm" style={{ alignSelf: 'flex-start' }} onClick={() => onChange([...ingredients, { id: uid(), item: '' }])}>
        <Icon name="plus" size={16} /> Ingredient
      </button>
    </div>
  );
};

/** Layer 2 of a brew: what goes into the coffee to make the drink. */
export const DrinkEditor = ({ drink, onChange }: { drink: DrinkAssembly; onChange: (d: DrinkAssembly | undefined) => void }) => {
  const toast = useToast();
  const recipes = useLiveQuery(() => db.drinks.toArray(), []);
  const sorted = sortRecipes(recipes ?? []);
  const source = recipes?.find((r) => r.id === drink.recipeId);
  const changed = !source || source.name !== (drink.name ?? '').trim() || !sameIngredients(source.ingredients, drink.ingredients) || (source.notes ?? '') !== (drink.notes ?? '').trim();
  const canSave = !!drink.name?.trim() && drink.ingredients.some((i) => i.item.trim());

  const saveRecipe = async () => {
    const name = drink.name!.trim();
    const updating = source && source.name === name;
    const id = await saveDrinkRecipe({
      id: updating ? source.id : undefined,
      name,
      ingredients: drink.ingredients.map((i) => ({ ...i, item: i.item.trim(), amount: i.amount?.trim() || undefined })),
      notes: drink.notes?.trim() || undefined,
      favourite: source?.favourite ?? false,
    });
    onChange({ ...drink, recipeId: id });
    toast(updating ? 'Drink recipe updated' : 'Drink recipe saved');
  };

  return (
    <div className="stack" style={{ gap: 12 }}>
      {sorted.length > 0 && (
        <div className="stack" style={{ gap: 6 }}>
          <div className="label">Your drinks</div>
          <div className="tags">
            {sorted.map((r) => (
              <button key={r.id} type="button" className={`chip${drink.recipeId === r.id ? ' on' : ''}`} onClick={() => onChange(drinkFromRecipe(r))} title={describeIngredients(r)}>
                {r.favourite && '★ '}{r.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <Field label="Drink name"><TextInput value={drink.name ?? ''} onChange={(name) => onChange({ ...drink, name })} placeholder="e.g. Cherry espresso tonic" /></Field>
      <div className="field">
        <label>Added to the coffee</label>
        <IngredientRows ingredients={drink.ingredients} onChange={(ingredients) => onChange({ ...drink, ingredients })} />
      </div>
      <Field label="How to put it together">
        <textarea className="input" style={{ minHeight: 64 }} value={drink.notes ?? ''} onChange={(e) => onChange({ ...drink, notes: e.target.value })} placeholder="e.g. Ice first, tonic, then pour the shot slowly over the back of a spoon" />
      </Field>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {canSave && changed && (
          <button type="button" className="btn soft sm" onClick={saveRecipe}>
            <Icon name="check" size={16} /> {source && source.name === drink.name?.trim() ? 'Update recipe' : 'Save as drink recipe'}
          </button>
        )}
        <span className="spacer" />
        <button type="button" className="btn ghost sm" onClick={() => onChange(undefined)}>Remove drink</button>
      </div>
    </div>
  );
};
