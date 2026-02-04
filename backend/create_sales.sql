USE AmbarAnimoShop;
GO

IF OBJECT_ID('dbo.sales', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.sales (
        id INT IDENTITY(1,1) PRIMARY KEY,
        erp_order_id INT NOT NULL UNIQUE,
        issue_date DATE NOT NULL,
        total_value FLOAT NOT NULL,
        channel NVARCHAR(255) NOT NULL,
        status NVARCHAR(255) NOT NULL,
        items NVARCHAR(MAX) NOT NULL,
        sync_at DATE NULL
    );
    PRINT 'Tabela dbo.sales criada com sucesso!';
END
ELSE
BEGIN
    PRINT 'Tabela dbo.sales já existe.';
END
GO
