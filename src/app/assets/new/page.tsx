import { getTranslation } from '@/i18n/server';
import prisma from '@/lib/prisma';
import NewAssetForm from './NewAssetForm';

export default async function NewAssetPage() {
  const tr = await getTranslation();
  const [categories, properties, departments, allAssets] = await Promise.all([
    prisma.category.findMany({ include: { customFields: true } }),
    prisma.property.findMany(),
    prisma.department.findMany({ where: { isActive: true }, select: { id: true, name: true, code: true }, orderBy: { code: 'asc' } }),
    prisma.asset.findMany({ orderBy: { assetId: 'asc' } })
  ]);

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <h1 className="text-3xl font-bold mb-8">{tr("Add New Asset")}</h1>
      <NewAssetForm categories={categories} properties={properties} departments={departments} allAssets={allAssets} />
    </div>
  );
}
