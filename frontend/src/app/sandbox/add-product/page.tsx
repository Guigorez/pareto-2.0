'use client';

import {useState, type CSSProperties} from 'react';
import {
  VStack,
  HStack,
  Stack,
  StackItem,
  Layout,
  LayoutContent,
} from '@astryxdesign/core/Layout';
import {Grid} from '@astryxdesign/core/Grid';
import {Button} from '@astryxdesign/core/Button';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Selector} from '@astryxdesign/core/Selector';
import {CheckboxInput} from '@astryxdesign/core/CheckboxInput';
import {RadioList, RadioListItem} from '@astryxdesign/core/RadioList';
import {Link} from '@astryxdesign/core/Link';
import {Divider} from '@astryxdesign/core/Divider';
import {Card} from '@astryxdesign/core/Card';
import {Collapsible} from '@astryxdesign/core/Collapsible';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {useMediaQuery} from '@astryxdesign/core/hooks';
import {Section} from '@astryxdesign/core/Section';
import {Center} from '@astryxdesign/core/Center';
import {Thumbnail} from '@astryxdesign/core/Thumbnail';
import {Icon} from '@astryxdesign/core/Icon';
import {PackageIcon} from 'lucide-react';

const VOLTAGE_OPTIONS = ['127V', '220V', 'BIVOLT'];

// Product photos from the user's snippet
const ITEM_IMAGES: Record<string, {src: string}> = {
  '1': { src: 'https://lookaside.facebook.com/assets/astryx/light-product-1.png' },
  '2': { src: 'https://lookaside.facebook.com/assets/astryx/light-product-4.png' },
  '3': { src: 'https://lookaside.facebook.com/assets/astryx/light-product-5.png' },
};

const formColBasis: CSSProperties = {flexBasis: 0};
const summaryContent: CSSProperties = {paddingBlockStart: 'var(--spacing-2)'};
const summarySticky: CSSProperties = {
  flexBasis: 0,
  position: 'sticky',
  top: 'var(--spacing-4)',
  alignSelf: 'flex-start',
};
const summaryMobileOrder: CSSProperties = {order: -1};

const fmt = (n: number) => `$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtReal = (n: number) => `R$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function AddProductSandbox() {
  const isMobile = useMediaQuery('(max-width: 767px)');
  
  // Basic Info
  const [productName, setProductName] = useState('');
  const [description, setDescription] = useState('');
  
  // Voltage
  const [voltageMode, setVoltageMode] = useState('single');
  const [voltage, setVoltage] = useState('');
  const [unitFob, setUnitFob] = useState<number | undefined>(undefined);
  const [salePrice, setSalePrice] = useState<number | undefined>(undefined);
  const [quantity, setQuantity] = useState<number | undefined>(undefined);
  const [sku, setSku] = useState('');
  
  // Dual voltage states
  const [fob127, setFob127] = useState<number | undefined>(undefined);
  const [venda127, setVenda127] = useState<number | undefined>(undefined);
  const [qty127, setQty127] = useState<number | undefined>(undefined);
  const [sku127, setSku127] = useState('');
  
  const [fob220, setFob220] = useState<number | undefined>(undefined);
  const [venda220, setVenda220] = useState<number | undefined>(undefined);
  const [qty220, setQty220] = useState<number | undefined>(undefined);
  const [sku220, setSku220] = useState('');

  // Shipping
  const [ctnL, setCtnL] = useState<number | undefined>(undefined);
  const [ctnW, setCtnW] = useState<number | undefined>(undefined);
  const [ctnH, setCtnH] = useState<number | undefined>(undefined);
  const [ctnNW, setCtnNW] = useState<number | undefined>(undefined);
  const [ctnGW, setCtnGW] = useState<number | undefined>(undefined);
  const [qtyPerCtn, setQtyPerCtn] = useState<number | undefined>(1);

  // Tech Info
  const [ncm, setNcm] = useState('');
  const [factoryCode, setFactoryCode] = useState('');
  const [supplier, setSupplier] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');

  // Derived totals
  const isDual = voltageMode === 'dual';
  const totalFob = isDual 
    ? ((qty127 || 0) * (fob127 || 0)) + ((qty220 || 0) * (fob220 || 0))
    : ((quantity || 0) * (unitFob || 0));
  
  const totalQty = isDual 
    ? (qty127 || 0) + (qty220 || 0)
    : (quantity || 0);

  const totalSale = isDual 
    ? ((qty127 || 0) * (venda127 || 0)) + ((qty220 || 0) * (venda220 || 0))
    : ((quantity || 0) * (salePrice || 0));

  const cbmPerCarton = ((ctnL || 0) * (ctnW || 0) * (ctnH || 0)) / 1_000_000;
  const cbmPerUnit = cbmPerCarton / (qtyPerCtn || 1);
  const totalCbm = totalQty * cbmPerUnit;

  return (
    <Layout
      height="fill"
      content={
        <LayoutContent padding={0}>
          <Center axis="horizontal">
            <Section
              variant="transparent"
              maxWidth={1100}
              width="100%"
              padding={6}>
              <VStack gap={5}>
                {/* Page header */}
                <VStack gap={6}>
                  <VStack gap={2}>
                    <Text type="display-1" as="h1">
                      Adicionar Produto ao Contêiner
                    </Text>
                  </VStack>
                  <Divider />
                </VStack>

                <Stack
                  direction={isMobile ? 'vertical' : 'horizontal'}
                  gap={8}
                  vAlign="start">
                  <StackItem
                    size="fill"
                    style={isMobile ? undefined : formColBasis}>
                    <VStack gap={8}>
                      
                      {/* Basic Info */}
                      <VStack gap={3}>
                        <Text type="large" weight="bold">Informações Básicas</Text>
                        <TextInput
                          size="lg"
                          label="Produto (Busca ou Novo)"
                          placeholder="Nome do produto"
                          value={productName}
                          onChange={setProductName}
                        />
                        <TextInput
                          size="lg"
                          label="Descrição"
                          placeholder="Descrição detalhada"
                          value={description}
                          onChange={setDescription}
                        />
                      </VStack>

                      {/* Voltage */}
                      <VStack gap={3}>
                        <Text type="large" weight="bold">Voltagem</Text>
                        <RadioList
                          label="Selecione a Voltagem"
                          value={voltageMode}
                          onChange={setVoltageMode}>
                          <RadioListItem
                            value="single"
                            label="Voltagem Única"
                          />
                          <RadioListItem
                            value="dual"
                            label="Voltagem Dupla (127V + 220V)"
                          />
                        </RadioList>

                        <VStack gap={3}>
                          {!isDual ? (
                            <Grid columns={1} gap={3} style={{gridTemplateColumns: 'repeat(5, 1fr)'}}>
                              <StackItem style={{gridColumn: 'span 1'}}>
                                <Selector
                                  size="lg"
                                  label="Opção"
                                  placeholder="Selecione"
                                  options={VOLTAGE_OPTIONS}
                                  value={voltage}
                                  onChange={setVoltage}
                                />
                              </StackItem>
                              <StackItem style={{gridColumn: 'span 1'}}>
                                <NumberInput size="lg" label="FOB (US$)" value={unitFob} onChange={setUnitFob} />
                              </StackItem>
                              <StackItem style={{gridColumn: 'span 1'}}>
                                <NumberInput size="lg" label="Venda (R$)" value={salePrice} onChange={setSalePrice} />
                              </StackItem>
                              <StackItem style={{gridColumn: 'span 1'}}>
                                <NumberInput size="lg" label="Quantidade" value={quantity} onChange={setQuantity} isIntegerOnly />
                              </StackItem>
                              <StackItem style={{gridColumn: 'span 1'}}>
                                <TextInput size="lg" label="SKU" placeholder="SKU" value={sku} onChange={setSku} />
                              </StackItem>
                            </Grid>
                          ) : (
                            <VStack gap={4}>
                              <HStack gap={3} vAlign="end">
                                <Text type="large" weight="bold" style={{width: 60}}>127V</Text>
                                <NumberInput size="lg" label="FOB (US$)" value={fob127} onChange={setFob127} />
                                <NumberInput size="lg" label="Venda (R$)" value={venda127} onChange={setVenda127} />
                                <NumberInput size="lg" label="Quantidade" value={qty127} onChange={setQty127} isIntegerOnly />
                                <TextInput size="lg" label="SKU" placeholder="SKU-127V" value={sku127} onChange={setSku127} />
                              </HStack>
                              <HStack gap={3} vAlign="end">
                                <Text type="large" weight="bold" style={{width: 60}}>220V</Text>
                                <NumberInput size="lg" label="FOB (US$)" value={fob220} onChange={setFob220} />
                                <NumberInput size="lg" label="Venda (R$)" value={venda220} onChange={setVenda220} />
                                <NumberInput size="lg" label="Quantidade" value={qty220} onChange={setQty220} isIntegerOnly />
                                <TextInput size="lg" label="SKU" placeholder="SKU-220V" value={sku220} onChange={setSku220} />
                              </HStack>
                            </VStack>
                          )}
                        </VStack>
                      </VStack>

                      {/* Shipping */}
                      <VStack gap={3}>
                        <Text type="large" weight="bold">Dados de Envio</Text>
                        <Grid columns={3} gap={3}>
                          <NumberInput size="lg" label="CTN Length (cm)" value={ctnL} onChange={setCtnL} />
                          <NumberInput size="lg" label="CTN Width (cm)" value={ctnW} onChange={setCtnW} />
                          <NumberInput size="lg" label="CTN Height (cm)" value={ctnH} onChange={setCtnH} />
                          <NumberInput size="lg" label="CTN Net Weight (kg)" value={ctnNW} onChange={setCtnNW} />
                          <NumberInput size="lg" label="CTN Gross Weight (kg)" value={ctnGW} onChange={setCtnGW} />
                          <NumberInput size="lg" label="Qtd por Cartoon" value={qtyPerCtn} onChange={setQtyPerCtn} isIntegerOnly />
                        </Grid>
                      </VStack>

                      {/* Tech */}
                      <VStack gap={3}>
                        <Text type="large" weight="bold">Dados Técnicos</Text>
                        <Grid columns={3} gap={3}>
                          <TextInput size="lg" label="NCM" placeholder="Escolha..." value={ncm} onChange={setNcm} />
                          <TextInput size="lg" label="Código da Fábrica" placeholder="Cód." value={factoryCode} onChange={setFactoryCode} />
                          <TextInput size="lg" label="Fabricante" placeholder="Nome do fornecedor" value={supplier} onChange={setSupplier} />
                        </Grid>
                        <TextInput size="lg" label="URL da Foto" placeholder="https://..." value={photoUrl} onChange={setPhotoUrl} />
                      </VStack>

                    </VStack>
                  </StackItem>

                  <StackItem
                    size="fill"
                    style={isMobile ? summaryMobileOrder : summarySticky}>
                    <Card padding={5}>
                      <VStack gap={4}>
                        <Collapsible
                          trigger="Resumo da Compra"
                          defaultIsOpen={true}>
                          <VStack gap={4} style={summaryContent}>
                            
                            {!isDual ? (
                              <VStack gap={3}>
                                <HStack gap={3} vAlign="start">
                                  <Thumbnail src={photoUrl || ITEM_IMAGES['1'].src} alt="Product" />
                                  <StackItem size="fill">
                                    <VStack gap={1}>
                                      <HStack gap={2} hAlign="between" vAlign="start">
                                        <Text type="body" weight="medium">
                                          {productName || "Produto Sem Nome"} {voltage && voltage}
                                        </Text>
                                      </HStack>
                                      <Text type="supporting" color="secondary">
                                        {factoryCode || "Sem Código"}
                                      </Text>
                                      <HStack hAlign="between" vAlign="center">
                                        <Text type="supporting" color="secondary">Qtd: {totalQty}</Text>
                                        <VStack gap={0} hAlign="end">
                                          <Text type="body" color="secondary">FOB: {fmt(unitFob || 0)}</Text>
                                          <Text type="body" weight="bold" style={{color: '#16a34a'}}>Venda: {fmtReal(salePrice || 0)}</Text>
                                        </VStack>
                                      </HStack>
                                    </VStack>
                                  </StackItem>
                                </HStack>
                                <Divider />
                              </VStack>
                            ) : (
                              <VStack gap={3}>
                                <HStack gap={3} vAlign="start">
                                  <Thumbnail src={photoUrl || ITEM_IMAGES['1'].src} alt="Product" />
                                  <StackItem size="fill">
                                    <VStack gap={1}>
                                      <Text type="body" weight="medium">{productName || "Produto Sem Nome"} 127V</Text>
                                      <Text type="supporting" color="secondary">{factoryCode || "Sem Código"}</Text>
                                      <HStack hAlign="between" vAlign="center">
                                        <Text type="supporting" color="secondary">Qtd: {qty127 || 0}</Text>
                                        <VStack gap={0} hAlign="end">
                                          <Text type="body" color="secondary">FOB: {fmt(fob127 || 0)}</Text>
                                          <Text type="body" weight="bold" style={{color: '#16a34a'}}>Venda: {fmtReal(venda127 || 0)}</Text>
                                        </VStack>
                                      </HStack>
                                    </VStack>
                                  </StackItem>
                                </HStack>
                                <Divider />
                                <HStack gap={3} vAlign="start">
                                  <Thumbnail src={photoUrl || ITEM_IMAGES['2'].src} alt="Product" />
                                  <StackItem size="fill">
                                    <VStack gap={1}>
                                      <Text type="body" weight="medium">{productName || "Produto Sem Nome"} 220V</Text>
                                      <Text type="supporting" color="secondary">{factoryCode || "Sem Código"}</Text>
                                      <HStack hAlign="between" vAlign="center">
                                        <Text type="supporting" color="secondary">Qtd: {qty220 || 0}</Text>
                                        <VStack gap={0} hAlign="end">
                                          <Text type="body" color="secondary">FOB: {fmt(fob220 || 0)}</Text>
                                          <Text type="body" weight="bold" style={{color: '#16a34a'}}>Venda: {fmtReal(venda220 || 0)}</Text>
                                        </VStack>
                                      </HStack>
                                    </VStack>
                                  </StackItem>
                                </HStack>
                                <Divider />
                              </VStack>
                            )}

                            {/* Order total subsection */}
                            <VStack gap={3}>
                              <Text type="large" weight="bold">
                                Compra Total
                              </Text>
                              <VStack gap={2}>
                                <HStack hAlign="between" vAlign="center">
                                  <Text type="body" color="secondary">Preço FOB Total</Text>
                                  <Text type="body" weight="medium">{fmt(totalFob)}</Text>
                                </HStack>
                                <HStack hAlign="between" vAlign="center">
                                  <Text type="body" color="secondary">Quantidade Total</Text>
                                  <Text type="body" weight="medium">{totalQty} un</Text>
                                </HStack>
                                <HStack hAlign="between" vAlign="center">
                                  <Text type="body" color="secondary">Volume Estimado (CBM)</Text>
                                  <Text type="body" weight="medium">{totalCbm.toFixed(3)} m³</Text>
                                </HStack>
                              </VStack>
                              <Divider />
                              <HStack hAlign="between" vAlign="center">
                                <Text type="large" weight="bold">Venda Total Est.</Text>
                                <Text type="large" weight="bold">{fmtReal(totalSale)}</Text>
                              </HStack>
                            </VStack>
                            <Button
                              label="SALVAR PRODUTO"
                              variant="primary"
                              size="lg"
                              style={{width: '100%', marginTop: 'var(--spacing-4)'}}
                              onClick={() => {}}
                            />
                          </VStack>
                        </Collapsible>
                      </VStack>
                    </Card>
                  </StackItem>
                </Stack>
              </VStack>
            </Section>
          </Center>
        </LayoutContent>
      }
    />
  );
}
